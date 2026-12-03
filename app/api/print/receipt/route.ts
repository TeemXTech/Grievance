export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getAuthUser, hasRole } from "@/lib/auth-middleware"

export async function GET(request: NextRequest) {
  const user = await getAuthUser(request)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!hasRole(user, "MINISTER", "PA", "ADMIN", "BACK_OFFICER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 })

  const petition = await prisma.petitionRequest.findUnique({
    where: { id },
    select: {
      id: true,
      trackingNumber: true,
      type: true,
      title: true,
      applicantName: true,
      applicantPhone: true,
      villageName: true,
      mandalName: true,
      status: true,
      priority: true,
      createdAt: true,
      qrCode: true,
    },
  })

  if (!petition) return NextResponse.json({ error: "Petition not found" }, { status: 404 })

  return NextResponse.json({ success: true, data: petition })
}
