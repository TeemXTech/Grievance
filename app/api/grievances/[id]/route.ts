export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthUser, stripPrivateFields } from "@/lib/auth-middleware"
import { createAuditLog } from "@/lib/audit-log"
import { sanitizeInput } from "@/lib/input-sanitizer"
import { GrievanceStatus, Priority } from "@prisma/client"
import { z } from "zod"

const READ_ROLES   = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "OFFICER", "FIELD_OFFICER", "PUBLIC"]
const UPDATE_ROLES = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "OFFICER"]

const updateSchema = z.object({
  status:       z.nativeEnum(GrievanceStatus).optional(),
  priority:     z.nativeEnum(Priority).optional(),
  assignedToId: z.string().cuid().optional().nullable(),
  remarks:      z.string().max(1000).optional(),
  title:        z.string().min(5).max(200).optional(),
  description:  z.string().min(10).max(2000).optional(),
})

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!READ_ROLES.includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const grievance = await prisma.grievance.findUnique({
      where: { id: params.id },
      include: {
        category:      true,
        assignedTo:    { select: { id: true, name: true, email: true, role: true } },
        attachments:   true,
        statusUpdates: {
          include: { user: { select: { name: true, role: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    })

    if (!grievance) return NextResponse.json({ error: "Grievance not found" }, { status: 404 })

    // PUBLIC: can only view their own grievances
    if (user.role === "PUBLIC" && grievance.requesterPhone !== user.phone) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    return NextResponse.json({ success: true, grievance: stripPrivateFields(grievance as any, user) })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!UPDATE_ROLES.includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const body      = await req.json()
    const validated = updateSchema.parse(body)

    const existing = await prisma.grievance.findUnique({ where: { id: params.id } })
    if (!existing) return NextResponse.json({ error: "Grievance not found" }, { status: 404 })

    const updateData: any = {}
    if (validated.status       !== undefined) updateData.status       = validated.status
    if (validated.priority     !== undefined) updateData.priority     = validated.priority
    if (validated.assignedToId !== undefined) updateData.assignedToId = validated.assignedToId
    if (validated.title)        updateData.title       = sanitizeInput(validated.title)
    if (validated.description)  updateData.description = sanitizeInput(validated.description)
    if (validated.remarks)      updateData.remarks     = sanitizeInput(validated.remarks)

    const updated = await prisma.grievance.update({ where: { id: params.id }, data: updateData })

    // Status timeline entry if status changed
    if (validated.status && validated.status !== existing.status) {
      await prisma.grievanceStatusUpdate.create({
        data: {
          grievanceId: params.id,
          userId:      user.id,
          oldStatus:   existing.status,
          newStatus:   validated.status,
          remarks:     validated.remarks,
        },
      })
    }

    await createAuditLog({
      action:     "UPDATE",
      entityType: "GRIEVANCE",
      entityId:   params.id,
      userId:     user.id,
      oldValues:  { status: existing.status, priority: existing.priority },
      newValues:  updateData,
    })

    return NextResponse.json({ success: true, grievance: updated })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed", details: error.errors }, { status: 400 })
    }
    console.error("PUT /api/grievances/[id] error:", error)
    return NextResponse.json({ error: "Failed to update grievance" }, { status: 500 })
  }
}
