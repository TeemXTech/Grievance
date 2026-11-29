export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthUser } from "@/lib/auth-middleware"
import { createAuditLog } from "@/lib/audit-log"
import { GrievanceStatus } from "@prisma/client"
import { z } from "zod"

const READ_ROLES   = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "OFFICER", "FIELD_OFFICER", "PUBLIC"]
const UPDATE_ROLES = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "OFFICER"]

const statusUpdateSchema = z.object({
  newStatus: z.nativeEnum(GrievanceStatus, { errorMap: () => ({ message: "Invalid status value" }) }),
  remarks: z.string().max(500).optional(),
  actualResolutionDate: z.string().datetime().optional(),
})

const STATUS_TRANSITIONS: Record<GrievanceStatus, GrievanceStatus[]> = {
  [GrievanceStatus.PENDING]:      [GrievanceStatus.ASSIGNED, GrievanceStatus.REJECTED],
  [GrievanceStatus.ASSIGNED]:     [GrievanceStatus.IN_PROGRESS, GrievanceStatus.REJECTED],
  [GrievanceStatus.IN_PROGRESS]:  [GrievanceStatus.UNDER_REVIEW, GrievanceStatus.REJECTED],
  [GrievanceStatus.UNDER_REVIEW]: [GrievanceStatus.RESOLVED, GrievanceStatus.IN_PROGRESS, GrievanceStatus.REJECTED],
  [GrievanceStatus.RESOLVED]:     [GrievanceStatus.CLOSED, GrievanceStatus.IN_PROGRESS],
  [GrievanceStatus.CLOSED]:       [],
  [GrievanceStatus.REJECTED]:     [GrievanceStatus.PENDING],
  [GrievanceStatus.WIP]:          [GrievanceStatus.IN_PROGRESS, GrievanceStatus.RESOLVED, GrievanceStatus.REJECTED],
}

// GET — status history (auth required)
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!READ_ROLES.includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const grievance = await prisma.grievance.findUnique({ where: { id: params.id } })
    if (!grievance) return NextResponse.json({ error: "Grievance not found" }, { status: 404 })

    const statusUpdates = await prisma.grievanceStatusUpdate.findMany({
      where: { grievanceId: params.id },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: "desc" },
    })

    return NextResponse.json({
      currentStatus: grievance.status,
      statusUpdates,
      allowedTransitions: STATUS_TRANSITIONS[grievance.status],
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// POST — update status (role-gated)
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!UPDATE_ROLES.includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const body = await req.json()
    const validated = statusUpdateSchema.parse(body)

    const grievance = await prisma.grievance.findUnique({ where: { id: params.id } })
    if (!grievance) return NextResponse.json({ error: "Grievance not found" }, { status: 404 })

    const allowed = STATUS_TRANSITIONS[grievance.status]
    if (!allowed.includes(validated.newStatus)) {
      return NextResponse.json(
        { error: "Invalid status transition", currentStatus: grievance.status, allowedTransitions: allowed },
        { status: 400 }
      )
    }

    const updateData: any = { status: validated.newStatus, lastActionDate: new Date() }
    if (validated.newStatus === GrievanceStatus.RESOLVED && validated.actualResolutionDate) {
      updateData.actualResolutionDate = new Date(validated.actualResolutionDate)
    }

    const updated = await prisma.grievance.update({
      where: { id: params.id },
      data: updateData,
      include: { category: true, assignedTo: true, attachments: true },
    })

    const statusUpdate = await prisma.grievanceStatusUpdate.create({
      data: {
        grievanceId: params.id,
        userId: user.id,
        oldStatus: grievance.status,
        newStatus: validated.newStatus,
        remarks: validated.remarks,
      },
      include: { user: { select: { id: true, name: true, role: true } } },
    })

    await createAuditLog({
      action: "STATUS_CHANGE",
      entityType: "GRIEVANCE",
      entityId: params.id,
      userId: user.id,
      oldValues: { status: grievance.status },
      newValues: { status: validated.newStatus, updatedBy: user.name },
    })

    return NextResponse.json({
      success: true,
      grievance: updated,
      statusUpdate,
      message: `Status updated from ${grievance.status} to ${validated.newStatus}`,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed", details: error.errors }, { status: 400 })
    }
    console.error("Error updating grievance status:", error)
    return NextResponse.json({ error: "Failed to update grievance status" }, { status: 500 })
  }
}
