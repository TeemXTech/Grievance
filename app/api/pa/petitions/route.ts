export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAuthUser, hasRole } from '@/lib/auth-middleware'
import { runOverdueEscalation } from '@/lib/overdue-escalation'
import { createAuditLog } from '@/lib/audit-log'
import { sanitizeInput } from '@/lib/input-sanitizer'

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthUser(req)
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    if (!hasRole(user, 'MINISTER', 'PA', 'ADMIN')) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    // Lazy overdue escalation — runs silently, never blocks the response
    runOverdueEscalation().catch(() => {})
    const { searchParams } = new URL(req.url)
    const type = searchParams.get('type')
    const status = searchParams.get('status')
    const overdueOnly = searchParams.get('overdue') === 'true'
    const search = searchParams.get('search') || ''

    const where: any = {}

    if (type && type !== 'ALL') {
      where.type = type
    }

    if (status && status !== 'ALL') {
      where.status = status
    }

    if (search) {
      where.OR = [
        { trackingNumber: { contains: search, mode: 'insensitive' } },
        { title: { contains: search, mode: 'insensitive' } },
        { applicantName: { contains: search, mode: 'insensitive' } },
        { applicantPhone: { contains: search, mode: 'insensitive' } },
        { villageName: { contains: search, mode: 'insensitive' } },
        { mandalName: { contains: search, mode: 'insensitive' } },
        { referredByLeaderName: { contains: search, mode: 'insensitive' } },
        { assignedDepartment: { contains: search, mode: 'insensitive' } },
      ]
    }

    const petitions = await prisma.petitionRequest.findMany({
      where,
      include: {
        referredByLeader: true,
        handlingPa:       { select: { id: true, name: true, email: true, phone: true } },
        assignedOfficial: { select: { id: true, name: true, email: true, phone: true } },
        timeline: { orderBy: { createdAt: 'desc' } },
        attachments: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    // Compute dynamic overdue flag based on daysAllowed and createdAt
    const now = new Date()
    const enriched = petitions.map((p) => {
      const createdDate = new Date(p.createdAt)
      const daysPassed = Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 60 * 60 * 24))
      const isOverdue =
        p.status !== 'SANCTIONED' &&
        p.status !== 'RESOLVED' &&
        p.status !== 'CLOSED' &&
        daysPassed >= (p.daysAllowed || 7)

      return {
        ...p,
        daysPassed,
        isOverdue: isOverdue || p.isOverdue,
      }
    })

    const finalResult = overdueOnly ? enriched.filter((p) => p.isOverdue) : enriched

    return NextResponse.json({
      success: true,
      count: finalResult.length,
      petitions: finalResult,
      summary: {
        total: petitions.length,
        overdueCount: enriched.filter((p) => p.isOverdue).length,
        cmrfCount: petitions.filter((p) => p.type === 'CMRF_MEDICAL').length,
        transferCount: petitions.filter((p) => p.type === 'EMPLOYEE_TRANSFER').length,
        jobCount: petitions.filter((p) => p.type === 'JOB_EMPLOYMENT').length,
        grievanceCount: petitions.filter((p) => p.type === 'PERSONAL_GRIEVANCE').length,
        resolvedCount: petitions.filter((p) => p.status === 'RESOLVED' || p.status === 'SANCTIONED').length,
      },
    })
  } catch (error: any) {
    console.error('Error fetching petitions:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUser(req)
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    if (!hasRole(user, 'MINISTER', 'PA', 'ADMIN')) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json()
    const {
      type = 'PERSONAL_GRIEVANCE',
      title,
      description,
      priority = 'MEDIUM',
      applicantName,
      applicantPhone,
      applicantAadhar,
      applicantAddress,
      district = 'Peddapalli',
      mandalName,
      villageName,
      referredByLeaderId,
      referredByLeaderName,
      leaderEndorsementNote,
      handlingPaId,
      handlingPaName = user.name,
      assignedDepartment,
      assignedOfficialName,
      privateNotes,
      hospitalName,
      medicalCondition,
      requestedAmount,
      currentPosting,
      requestedPosting,
      employeeDesignation,
      qualification,
      skillsOrResumeNotes,
      daysAllowed = 7,
    } = body

    if (!title || !applicantName || !applicantPhone) {
      return NextResponse.json(
        { success: false, error: 'Title, applicant name, and phone are required.' },
        { status: 400 }
      )
    }

    const prefix =
      type === 'CMRF_MEDICAL'        ? 'CMRF'
      : type === 'JOB_EMPLOYMENT'    ? 'JOB'
      : type === 'EMPLOYEE_TRANSFER' ? 'TRF'
      : type === 'SCHEME_FINANCIAL'  ? 'SCH'
      : 'REQ'
    const yearStr = new Date().getFullYear()
    const prefixFull = `REQ-${prefix}-${yearStr}-`
    const dueDate = new Date(Date.now() + (parseInt(daysAllowed) || 7) * 24 * 60 * 60 * 1000)

    // Generate tracking number + create petition atomically — prevents race condition
    const [newPetition] = await prisma.$transaction(async (tx) => {
      const last = await tx.petitionRequest.findFirst({
        where: { trackingNumber: { startsWith: prefixFull } },
        orderBy: { trackingNumber: 'desc' },
      })
      const seq = last ? parseInt(last.trackingNumber.split('-').pop()!, 10) + 1 : 1
      const trackingNumber = `${prefixFull}${String(seq).padStart(4, '0')}`
      const qrCode = `QR-${trackingNumber}`

      const petition = await tx.petitionRequest.create({
        data: {
          trackingNumber,
          type,
          title:                sanitizeInput(title),
          description:          description          ? sanitizeInput(description)          : sanitizeInput(title),
          priority,
          status:               'SUBMITTED_TO_PA',
          applicantName:        sanitizeInput(applicantName),
          applicantPhone:       sanitizeInput(applicantPhone),
          applicantAadhar:      applicantAadhar      ? sanitizeInput(applicantAadhar)      : null,
          applicantAddress:     applicantAddress     ? sanitizeInput(applicantAddress)     : null,
          district:             sanitizeInput(district),
          mandalName:           mandalName           ? sanitizeInput(mandalName)           : null,
          villageName:          villageName          ? sanitizeInput(villageName)          : null,
          referredByLeaderId:   referredByLeaderId   || null,
          referredByLeaderName: referredByLeaderName ? sanitizeInput(referredByLeaderName) : null,
          leaderEndorsementNote:leaderEndorsementNote ? sanitizeInput(leaderEndorsementNote) : null,
          handlingPaId:         handlingPaId         || null,
          handlingPaName:       sanitizeInput(handlingPaName || user.name),
          assignedDepartment:   assignedDepartment   ? sanitizeInput(assignedDepartment)   : 'General Administration',
          assignedOfficialName: assignedOfficialName ? sanitizeInput(assignedOfficialName) : null,
          privateNotes:         privateNotes         ? sanitizeInput(privateNotes)         : null,
          hospitalName:         hospitalName         ? sanitizeInput(hospitalName)         : null,
          medicalCondition:     medicalCondition     ? sanitizeInput(medicalCondition)     : null,
          requestedAmount:      requestedAmount      ? parseFloat(requestedAmount)         : null,
          currentPosting:       currentPosting       ? sanitizeInput(currentPosting)       : null,
          requestedPosting:     requestedPosting     ? sanitizeInput(requestedPosting)     : null,
          employeeDesignation:  employeeDesignation  ? sanitizeInput(employeeDesignation)  : null,
          qualification:        qualification        ? sanitizeInput(qualification)        : null,
          skillsOrResumeNotes:  skillsOrResumeNotes  ? sanitizeInput(skillsOrResumeNotes)  : null,
          daysAllowed:          parseInt(daysAllowed) || 7,
          dueDate,
          qrCode,
        },
      })

      await tx.requestTimeline.create({
        data: {
          petitionRequestId: petition.id,
          fromStatus:        'PENDING',
          toStatus:          'SUBMITTED_TO_PA',
          actionTaken:       'Petition logged in PA Office Command Center',
          remarks:           leaderEndorsementNote ? `Referred by: ${referredByLeaderName}` : 'Direct intake at Praja Darbar',
          performedByName:   sanitizeInput(handlingPaName || user.name),
          performedByRole:   'PA',
          isPrivateNote:     false,
        },
      })

      return [petition]
    })

    await createAuditLog({ action: 'CREATE', entityType: 'PETITION', entityId: newPetition.id, userId: user.id, newValues: { trackingNumber: newPetition.trackingNumber, type, applicantName } })

    return NextResponse.json({
      success: true,
      message: 'Petition successfully created',
      petition: newPetition,
    })
  } catch (error: any) {
    console.error('Error creating petition:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}
