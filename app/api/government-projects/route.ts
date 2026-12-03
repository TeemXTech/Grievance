export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthUser, hasRole } from "@/lib/auth-middleware"
import { sanitizeInput } from "@/lib/input-sanitizer"
import { createAuditLog } from "@/lib/audit-log"

const READ_ROLES  = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "FIELD_OFFICER"]
const WRITE_ROLES = ["PA", "ADMIN", "BACK_OFFICER"]

const CAT_CODE: Record<string, string> = {
  ROADS_BRIDGES: "RD", DRINKING_WATER: "WTR", EDUCATION_SCHOOLS: "SCH",
  HEALTH_CLINICS: "HLT", COMMUNITY_HALL: "CH", ELECTRICITY_LIGHTS: "EL",
  DRAINAGE_SANITATION: "DR", IRRIGATION_LAKES: "IR",
}

export async function GET(request: NextRequest) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!READ_ROLES.includes(user.role))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const status   = searchParams.get("status")
  const search   = searchParams.get("search")
  const mandal   = searchParams.get("mandal")
  const category = searchParams.get("category")

  const where: any = {}
  if (status && status !== "all") where.stage = status
  if (mandal)   where.mandalName = { contains: mandal, mode: "insensitive" }
  if (category) where.category   = category
  if (search) {
    where.OR = [
      { title:       { contains: search, mode: "insensitive" } },
      { workCode:    { contains: search, mode: "insensitive" } },
      { villageName: { contains: search, mode: "insensitive" } },
      { mandalName:  { contains: search, mode: "insensitive" } },
    ]
  }

  const works = await prisma.publicWork.findMany({
    where,
    include: {
      requestedByLeader: true,
      milestones:  { orderBy: { createdAt: "desc" } },
      attachments: true,
    },
    orderBy: { createdAt: "desc" },
  })

  return NextResponse.json({ success: true, works })
}

export async function POST(request: NextRequest) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!WRITE_ROLES.includes(user.role))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const data = await request.json()
  const title = data.projectName || data.title
  if (!title?.trim())
    return NextResponse.json({ error: "Title is required" }, { status: 400 })

  const category = data.category || "ROADS_BRIDGES"
  const year     = new Date().getFullYear()
  const code     = CAT_CODE[category] || "WRK"
  const prefix   = `WRK-${code}-${year}-`

  // Generate workCode + create work atomically — prevents duplicate codes under concurrent requests
  const project = await prisma.$transaction(async (tx) => {
    const last = await tx.publicWork.findFirst({
      where: { workCode: { startsWith: prefix } },
      orderBy: { workCode: "desc" },
    })
    const seq      = last ? parseInt(last.workCode.split("-").pop()!, 10) + 1 : 1
    const workCode = `${prefix}${String(seq).padStart(4, "0")}`

    const work = await tx.publicWork.create({
      data: {
        workCode,
        title:            sanitizeInput(title),
        description:      data.description     ? sanitizeInput(data.description)     : null,
        category,
        stage:            data.status || data.stage || "PLANNED",
        estimatedBudget:  data.estimatedCost   ? parseFloat(data.estimatedCost)      : null,
        sanctionedBudget: data.actualCost      ? parseFloat(data.actualCost)         : null,
        villageName:      data.village || data.villageName || null,
        mandalName:       data.mandal  || data.mandalName  || null,
        district:         data.district        || "Peddapalli",
        privateNotes:     data.remarks || data.privateNotes || null,
        handlingPaId:     user.id,
        handlingPaName:   user.name,
        spentBudget:      0,
      },
    })

    await tx.workTimeline.create({
      data: {
        publicWorkId:   work.id,
        stage:          work.stage,
        percentageDone: 0,
        updateNote:     "Work created",
        updatedByName:  user.name,
        updatedByRole:  user.role,
      },
    })

    return work
  })

  await createAuditLog({ action: "CREATE", entityType: "PUBLIC_WORK", entityId: project.id, userId: user.id, newValues: { workCode: project.workCode, title: project.title } })
  return NextResponse.json({ success: true, work: project }, { status: 201 })
}
