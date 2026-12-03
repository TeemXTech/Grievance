export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthUser } from "@/lib/auth-middleware"

const READ_ROLES   = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "OFFICER", "FIELD_OFFICER", "PUBLIC"]
const UPLOAD_ROLES = ["PA", "ADMIN", "BACK_OFFICER", "OFFICER"]

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!READ_ROLES.includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const grievance = await prisma.grievance.findUnique({ where: { id: params.id }, select: { id: true, requesterPhone: true, assignedToId: true } })
  if (!grievance) return NextResponse.json({ error: "Grievance not found" }, { status: 404 })

  // PUBLIC can only see attachments on their own grievances (match by phone OR by assignedToId)
  if (user.role === "PUBLIC") {
    const ownByPhone = user.phone && grievance.requesterPhone === user.phone
    const ownById    = grievance.assignedToId === user.id
    if (!ownByPhone && !ownById) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
  }

  const attachments = await prisma.attachment.findMany({
    where: { grievanceId: params.id },
    orderBy: { createdAt: "desc" },
  })

  return NextResponse.json({ success: true, attachments })
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!UPLOAD_ROLES.includes(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const grievance = await prisma.grievance.findUnique({ where: { id: params.id }, select: { id: true } })
  if (!grievance) return NextResponse.json({ error: "Grievance not found" }, { status: 404 })

  const body = await req.json()
  const { fileName, originalName, url, mimeType, fileSize } = body

  if (!fileName || !originalName || !url || !mimeType) {
    return NextResponse.json({ error: "fileName, originalName, url, mimeType are required" }, { status: 400 })
  }

  const ALLOWED_MIME_TYPES = [
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "application/pdf", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ]
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    return NextResponse.json({ error: "File type not allowed" }, { status: 400 })
  }
  if (fileSize && fileSize > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "File size must be under 10 MB" }, { status: 400 })
  }

  const attachment = await prisma.attachment.create({
    data: {
      fileName,
      originalName,
      url,
      mimeType,
      fileSize:   fileSize   || 0,
      uploadedBy: user.name,
      grievanceId: params.id,
    },
  })

  return NextResponse.json({ success: true, attachment }, { status: 201 })
}
