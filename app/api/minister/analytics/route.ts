export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAuthUser, hasRole, stripPrivateFields } from '@/lib/auth-middleware'
import { sanitizeInput } from '@/lib/input-sanitizer'
import { createAuditLog } from '@/lib/audit-log'

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthUser(request)
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    if (!hasRole(user, 'MINISTER', 'PA', 'ADMIN')) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const mandal = searchParams.get('mandal') || 'all'
    const village = searchParams.get('village') || 'all'
    const leaderId = searchParams.get('leaderId')

    const leaderWhere: any = { isActive: true }
    if (mandal !== 'all') leaderWhere.mandalName = mandal
    if (village !== 'all') leaderWhere.villageName = village
    if (leaderId) leaderWhere.id = leaderId

    const [leaders, budgetAgg, petitionCounts] = await Promise.all([
      prisma.localLeader.findMany({
        where: leaderWhere,
        include: {
          referredRequests: { orderBy: { createdAt: 'desc' } },
          referredWorks: {
            include: { milestones: { orderBy: { createdAt: 'desc' } } },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
      // Use aggregate instead of findMany for budget totals — avoids OOM on large datasets
      prisma.publicWork.aggregate({
        _sum: { spentBudget: true, sanctionedBudget: true },
        _count: { id: true },
      }),
      prisma.petitionRequest.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
    ])

    const totalSpent      = budgetAgg._sum.spentBudget      ?? 0
    const totalSanctioned = budgetAgg._sum.sanctionedBudget  ?? 0
    const totalWorks      = budgetAgg._count.id

    const totalGrievances    = petitionCounts.reduce((s, r) => s + r._count.id, 0)
    const resolvedGrievances = petitionCounts.filter(r => r.status === 'RESOLVED' || r.status === 'SANCTIONED').reduce((s, r) => s + r._count.id, 0)
    const pendingGrievances  = petitionCounts.filter(r => r.status !== 'RESOLVED' && r.status !== 'SANCTIONED').reduce((s, r) => s + r._count.id, 0)
    const overdueGrievances  = await prisma.petitionRequest.count({ where: { isOverdue: true } })

    const completedWorks = await prisma.publicWork.count({ where: { stage: 'COMPLETED' } })
    const inProgressWorks = await prisma.publicWork.count({ where: { stage: 'IN_PROGRESS' } })
    const stuckWorks = await prisma.publicWork.count({ where: { stage: 'STUCK_DELAYED' } })

    // Strip privateNotes from leaders for non-privileged roles (Rule 7)
    const safeLeaders = leaders.map(l => stripPrivateFields(l as any, user))

    return NextResponse.json({
      success: true,
      totalGrievances,
      resolvedGrievances,
      pendingGrievances,
      overdueGrievances,
      totalWorks,
      completedWorks,
      inProgressWorks,
      stuckWorks,
      totalSpent,
      totalSanctioned,
      leaders: safeLeaders,
    })
  } catch (error: any) {
    console.error('Minister analytics error:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUser(request)
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    if (!hasRole(user, 'MINISTER', 'PA', 'ADMIN')) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json()
    const {
      name,
      phone,
      email,
      designation = 'Village Leader',
      partyRole,
      photoUrl,
      mandalName,
      villageName,
      notes,
      privateNotes,
    } = body

    if (!name || !phone) {
      return NextResponse.json({ success: false, error: 'Name and phone are required.' }, { status: 400 })
    }

    const leader = await prisma.localLeader.create({
      data: {
        name:        sanitizeInput(name),
        phone:       sanitizeInput(phone),
        email:       email       ? sanitizeInput(email)       : null,
        designation: sanitizeInput(designation),
        partyRole:   partyRole   ? sanitizeInput(partyRole)   : null,
        photoUrl:    photoUrl    || null,
        mandalName:  mandalName  ? sanitizeInput(mandalName)  : null,
        villageName: villageName ? sanitizeInput(villageName) : null,
        notes:       notes       ? sanitizeInput(notes)       : null,
        privateNotes:privateNotes ? sanitizeInput(privateNotes) : null,
        isActive:    true,
      },
    })

    await createAuditLog({ action: 'CREATE', entityType: 'LOCAL_LEADER', entityId: leader.id, userId: user.id, newValues: { name: leader.name, phone: leader.phone } })

    return NextResponse.json({
      success: true,
      message: 'Local leader added successfully',
      leader: stripPrivateFields(leader as any, user),
    })
  } catch (error: any) {
    console.error('Error adding local leader:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}
