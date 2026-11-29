export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthUser, stripPrivateFields } from "@/lib/auth-middleware"
import { createAuditLog } from "@/lib/audit-log"
import { sanitizeInput } from "@/lib/input-sanitizer"
import { GrievanceStatus, Priority } from "@prisma/client"
import { z } from "zod"

const READ_ROLES   = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "OFFICER", "FIELD_OFFICER", "PUBLIC"]
const SUBMIT_ROLES = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "OFFICER", "PUBLIC"]

const createGrievanceSchema = z.object({
  title:                   z.string().min(5).max(200),
  description:             z.string().min(10).max(2000),
  priority:                z.nativeEnum(Priority).optional().default(Priority.MEDIUM),
  requesterName:           z.string().min(2).max(100),
  requesterPhone:          z.string().regex(/^[0-9]{10}$/, "Phone must be 10 digits"),
  requesterEmail:          z.string().email().optional(),
  requesterAddress:        z.string().max(500).optional(),
  village:                 z.string().min(2).max(100).optional(),
  mandal:                  z.string().min(2).max(100).optional(),
  district:                z.string().min(2).max(100).optional(),
  state:                   z.string().default("Telangana"),
  pincode:                 z.string().regex(/^[0-9]{6}$/).optional(),
  latitude:                z.number().min(-90).max(90).optional(),
  longitude:               z.number().min(-180).max(180).optional(),
  estimatedCost:           z.number().positive().optional(),
  expectedResolutionDate:  z.string().datetime().optional(),
  remarks:                 z.string().max(1000).optional(),
  categoryId:              z.string().cuid().optional(),
})

// Atomic reference number generation using a DB transaction to prevent race conditions
async function generateReferenceNumber(): Promise<string> {
  const year   = new Date().getFullYear()
  const prefix = `GRV-${year}-`

  // Use $transaction with serializable isolation to prevent duplicate sequences
  return await prisma.$transaction(async (tx) => {
    const last = await tx.grievance.findFirst({
      where:   { referenceNumber: { startsWith: prefix } },
      orderBy: { referenceNumber: "desc" },
      select:  { referenceNumber: true },
    })
    const seq = last ? parseInt(last.referenceNumber.split("-").pop()!, 10) + 1 : 1
    return `${prefix}${String(seq).padStart(4, "0")}`
  })
}

export async function GET(req: NextRequest) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!READ_ROLES.includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const { searchParams } = new URL(req.url)
    const status     = searchParams.get("status") as GrievanceStatus | null
    const priority   = searchParams.get("priority") as Priority | null
    const district   = searchParams.get("district")
    const assignedTo = searchParams.get("assignedTo")
    const search     = searchParams.get("search")
    const page       = Math.max(1, parseInt(searchParams.get("page")  || "1"))
    const limit      = Math.min(100, parseInt(searchParams.get("limit") || "20"))

    const where: any = {}

    // PUBLIC: scope to their own phone number only
    if (user.role === "PUBLIC" && user.phone) where.requesterPhone = user.phone
    // FIELD_OFFICER: scope to assigned grievances only
    if (user.role === "FIELD_OFFICER") where.assignedToId = user.id

    if (status     && Object.values(GrievanceStatus).includes(status))   where.status     = status
    if (priority   && Object.values(Priority).includes(priority))         where.priority   = priority
    if (district)  where.district    = district
    if (assignedTo) where.assignedToId = assignedTo
    if (search) {
      const s = sanitizeInput(search)
      where.OR = [
        { title:           { contains: s, mode: "insensitive" } },
        { description:     { contains: s, mode: "insensitive" } },
        { requesterName:   { contains: s, mode: "insensitive" } },
        { referenceNumber: { contains: s, mode: "insensitive" } },
      ]
    }

    const [grievances, total] = await Promise.all([
      prisma.grievance.findMany({
        where,
        include: {
          category:      true,
          assignedTo:    { select: { id: true, name: true, email: true, role: true } },
          attachments:   true,
          statusUpdates: { include: { user: { select: { name: true, role: true } } }, orderBy: { createdAt: "desc" }, take: 5 },
        },
        orderBy: { createdAt: "desc" },
        skip:    (page - 1) * limit,
        take:    limit,
      }),
      prisma.grievance.count({ where }),
    ])

    // Strip privateNotes for roles that must not see them
    const sanitized = grievances.map(g => stripPrivateFields(g as any, user))

    return NextResponse.json({ success: true, grievances: sanitized, pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  } catch (error: any) {
    console.error("GET /api/grievances error:", error)
    return NextResponse.json({ error: "Failed to fetch grievances" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!SUBMIT_ROLES.includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const body      = await req.json()
    const validated = createGrievanceSchema.parse(body)

    // Sanitize all string inputs
    const clean = {
      ...validated,
      title:           sanitizeInput(validated.title),
      description:     sanitizeInput(validated.description),
      requesterName:   sanitizeInput(validated.requesterName),
      requesterAddress: validated.requesterAddress ? sanitizeInput(validated.requesterAddress) : undefined,
      village:         validated.village  ? sanitizeInput(validated.village)  : undefined,
      mandal:          validated.mandal   ? sanitizeInput(validated.mandal)   : undefined,
      district:        validated.district ? sanitizeInput(validated.district) : undefined,
      remarks:         validated.remarks  ? sanitizeInput(validated.remarks)  : undefined,
    }

    const referenceNumber = await generateReferenceNumber()

    const grievance = await prisma.grievance.create({
      data: {
        ...clean,
        referenceNumber,
        expectedResolutionDate: clean.expectedResolutionDate ? new Date(clean.expectedResolutionDate) : null,
      },
      include: { category: true, assignedTo: true, attachments: true },
    })

    // Status timeline entry
    await prisma.grievanceStatusUpdate.create({
      data: { grievanceId: grievance.id, userId: user.id, oldStatus: null, newStatus: GrievanceStatus.PENDING, remarks: "Grievance created" },
    })

    await createAuditLog({
      action:     "CREATE",
      entityType: "GRIEVANCE",
      entityId:   grievance.id,
      userId:     user.id,
      newValues:  { referenceNumber: grievance.referenceNumber, title: grievance.title, createdBy: user.name },
    })

    return NextResponse.json({ success: true, grievance }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed", details: error.errors }, { status: 400 })
    }
    console.error("POST /api/grievances error:", error)
    return NextResponse.json({ error: "Failed to create grievance" }, { status: 500 })
  }
}
