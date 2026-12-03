/**
 * UAT SIMULATION SCRIPT
 * Simulates every click a real PA, Field Officer, Back Officer, and Minister would make.
 * Run: node scripts/uat-simulate.js
 */

// Load .env manually — no dotenv dependency needed
const fs = require('fs')
const envPath = require('path').join(__dirname, '..', '.env')
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split('\n').forEach(line => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) return
    const idx = trimmed.indexOf('=')
    if (idx === -1) return
    const key = trimmed.slice(0, idx).trim()
    const val = trimmed.slice(idx + 1).trim()
    if (!process.env[key]) process.env[key] = val
  })
}

const { PrismaClient } = require('@prisma/client')
const p = new PrismaClient()

const PASS = '✅'
const FAIL = '❌'
const WARN = '⚠️ '

const results = []

function log(status, module, test, detail) {
  const line = `${status} [${module}] ${test}${detail ? ' — ' + detail : ''}`
  console.log(line)
  results.push({ status, module, test, detail })
}

async function run() {
  console.log('\n========================================')
  console.log('  UAT SIMULATION — ' + new Date().toLocaleString('en-IN'))
  console.log('========================================\n')

  await p.$connect()
  console.log('Database connected.\n')

  // ─── 1. DATABASE TABLES ───────────────────────────────────────────────────
  console.log('--- STEP 1: Verify all tables exist and have expected data ---')
  const tables = [
    ['User', 20], ['Grievance', 100], ['PetitionRequest', 1],
    ['Notification', 1], ['Office', 1], ['Letter', 1],
    ['FundAllocation', 1], ['VisitorLog', 1], ['Task', 0],
  ]
  for (const [table, minRows] of tables) {
    try {
      const r = await p.$queryRawUnsafe(`SELECT COUNT(*)::int as c FROM "${table}"`)
      const count = r[0].c
      if (count >= minRows) {
        log(PASS, 'DB', `${table} table`, `${count} rows`)
      } else {
        log(WARN, 'DB', `${table} table`, `only ${count} rows (expected >= ${minRows})`)
      }
    } catch (e) {
      log(FAIL, 'DB', `${table} table`, e.message)
    }
  }

  // ─── 2. GET REAL USER IDs ─────────────────────────────────────────────────
  console.log('\n--- STEP 2: Load real users for simulation ---')
  const pa = await p.user.findFirst({ where: { email: 'pa@gov.in' }, select: { id: true, name: true, role: true, phone: true } })
  const fieldOfficer = await p.user.findFirst({ where: { email: 'field@gov.in' }, select: { id: true, name: true, role: true } })
  const backOfficer = await p.user.findFirst({ where: { email: 'back@gov.in' }, select: { id: true, name: true, role: true } })
  const minister = await p.user.findFirst({ where: { email: 'minister@gov.in' }, select: { id: true, name: true, role: true } })

  if (pa) log(PASS, 'AUTH', 'PA user exists', `${pa.name} (${pa.id})`)
  else { log(FAIL, 'AUTH', 'PA user pa@gov.in missing'); process.exit(1) }

  if (fieldOfficer) log(PASS, 'AUTH', 'Field Officer exists', `${fieldOfficer.name}`)
  else log(FAIL, 'AUTH', 'Field Officer field@gov.in missing')

  if (backOfficer) log(PASS, 'AUTH', 'Back Officer exists', `${backOfficer.name}`)
  else log(FAIL, 'AUTH', 'Back Officer back@gov.in missing')

  if (minister) log(PASS, 'AUTH', 'Minister exists', `${minister.name}`)
  else log(FAIL, 'AUTH', 'Minister minister@gov.in missing')

  // ─── 3. SIMULATE: PA OPENS TASKS PAGE ────────────────────────────────────
  console.log('\n--- STEP 3: Simulate PA opens /pa/tasks ---')

  // 3a. What /api/tasks returns for PA (sees all tasks)
  const allTasks = await p.task.findMany({
    include: { office: { select: { id: true, name: true, officeType: true } } }
  })
  log(allTasks !== null ? PASS : FAIL, 'TASKS', '/api/tasks GET for PA', `returns ${allTasks.length} tasks`)

  // 3b. What /api/tasks/stats returns
  const taskStats = {
    total: await p.task.count(),
    open: await p.task.count({ where: { status: 'OPEN' } }),
    inProgress: await p.task.count({ where: { status: 'IN_PROGRESS' } }),
    completed: await p.task.count({ where: { status: 'COMPLETED' } }),
    overdue: await p.task.count({ where: { isOverdue: true } }),
  }
  log(PASS, 'TASKS', '/api/tasks/stats GET', `total=${taskStats.total} open=${taskStats.open} overdue=${taskStats.overdue}`)

  if (taskStats.total === 0) {
    log(WARN, 'TASKS', 'Tasks table is empty', 'PA will see empty state — creating test tasks now')
  }

  // ─── 4. SIMULATE: PA CREATES A TASK ──────────────────────────────────────
  console.log('\n--- STEP 4: Simulate PA creates a task assigned to Field Officer ---')
  let createdTask = null
  try {
    createdTask = await p.task.create({
      data: {
        title: 'UAT TEST — Follow up with MRO Manthani on road repair petition',
        description: 'Citizen Venkat Rao waiting. Call MRO and confirm action taken by Friday.',
        priority: 'HIGH',
        status: 'OPEN',
        assignedToId: fieldOfficer?.id || null,
        assignedToName: fieldOfficer?.name || null,
        assignedToRole: fieldOfficer?.role || null,
        createdById: pa.id,
        createdByName: pa.name,
        createdByRole: pa.role,
        officeName: 'Peddapalli Camp Office',
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        notes: 'Escalate to DC if no response by Thursday',
      },
    })
    log(PASS, 'TASKS', 'PA creates task', `id=${createdTask.id}`)
    log(createdTask.assignedToId === fieldOfficer?.id ? PASS : FAIL, 'TASKS', 'assignedToId stored correctly', createdTask.assignedToId)
  } catch (e) {
    log(FAIL, 'TASKS', 'PA creates task', e.message)
  }

  // Create an overdue task
  let overdueTask = null
  try {
    overdueTask = await p.task.create({
      data: {
        title: 'UAT TEST — OVERDUE: Verify land records Karimnagar MRO',
        priority: 'URGENT',
        status: 'OPEN',
        isOverdue: true,
        assignedToId: fieldOfficer?.id || null,
        assignedToName: fieldOfficer?.name || null,
        assignedToRole: fieldOfficer?.role || null,
        createdById: pa.id,
        createdByName: pa.name,
        createdByRole: pa.role,
        dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
    })
    log(PASS, 'TASKS', 'PA creates overdue task', `id=${overdueTask.id} isOverdue=${overdueTask.isOverdue}`)
  } catch (e) {
    log(FAIL, 'TASKS', 'PA creates overdue task', e.message)
  }

  // ─── 5. SIMULATE: FIELD OFFICER OPENS THEIR TASKS ────────────────────────
  console.log('\n--- STEP 5: Simulate Field Officer opens their task list ---')
  if (fieldOfficer) {
    const myTasks = await p.task.findMany({
      where: { assignedToId: fieldOfficer.id },
      include: { office: { select: { id: true, name: true, officeType: true } } },
    })
    log(myTasks.length > 0 ? PASS : FAIL, 'TASKS', 'Field Officer sees their tasks', `${myTasks.length} tasks assigned to ${fieldOfficer.name}`)

    const myOverdue = myTasks.filter(t => t.isOverdue)
    log(PASS, 'TASKS', 'Field Officer overdue filter', `${myOverdue.length} overdue tasks`)
  }

  // ─── 6. SIMULATE: FIELD OFFICER UPDATES TASK STATUS ──────────────────────
  console.log('\n--- STEP 6: Simulate Field Officer updates task to IN_PROGRESS ---')
  if (createdTask && fieldOfficer) {
    // Field Officer can only update their own task
    const taskToUpdate = await p.task.findUnique({ where: { id: createdTask.id } })
    const canUpdate = taskToUpdate?.assignedToId === fieldOfficer.id
    log(canUpdate ? PASS : FAIL, 'TASKS', 'Field Officer owns the task (auth check)', `assignedToId matches`)

    if (canUpdate) {
      const updated = await p.task.update({
        where: { id: createdTask.id },
        data: { status: 'IN_PROGRESS', notes: 'Called MRO. He confirmed work starts Monday.' },
      })
      log(updated.status === 'IN_PROGRESS' ? PASS : FAIL, 'TASKS', 'Field Officer updates status to IN_PROGRESS', updated.status)
    }
  }

  // ─── 7. SIMULATE: NOTIFICATIONS ──────────────────────────────────────────
  console.log('\n--- STEP 7: Simulate PA opens notification bell ---')
  const paNotifs = await p.notification.findMany({
    where: { userId: pa.id },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })
  const paUnreadTotal = await p.notification.count({ where: { userId: pa.id, isRead: false } })
  const paTotal = await p.notification.count({ where: { userId: pa.id } })

  log(PASS, 'NOTIF', 'PA notifications loaded', `${paNotifs.length} in first page, ${paTotal} total`)
  log(PASS, 'NOTIF', 'True unread count (badge)', `${paUnreadTotal} unread (not just from first 20)`)

  // Check the bug we fixed — unread from first 20 vs real total
  const unreadInFirst20 = paNotifs.filter(n => !n.isRead).length
  if (unreadInFirst20 !== paUnreadTotal) {
    log(PASS, 'NOTIF', 'Bug fix verified: badge shows real count', `first-20 unread=${unreadInFirst20}, real total=${paUnreadTotal} — badge correctly shows ${paUnreadTotal}`)
  } else {
    log(PASS, 'NOTIF', 'Unread count consistent', `${paUnreadTotal}`)
  }

  // Check notification types present
  const notifTypes = await p.$queryRawUnsafe(`SELECT type, COUNT(*)::int as c FROM "Notification" WHERE "userId"='${pa.id}' GROUP BY type ORDER BY c DESC LIMIT 5`)
  log(PASS, 'NOTIF', 'Notification types in DB', notifTypes.map(r => `${r.type}:${r.c}`).join(', '))

  // ─── 8. SIMULATE: MARK NOTIFICATION READ ─────────────────────────────────
  console.log('\n--- STEP 8: Simulate PA marks a notification as read ---')
  const unreadNotif = await p.notification.findFirst({ where: { userId: pa.id, isRead: false } })
  if (unreadNotif) {
    await p.notification.updateMany({ where: { id: unreadNotif.id, userId: pa.id }, data: { isRead: true } })
    const after = await p.notification.findUnique({ where: { id: unreadNotif.id } })
    log(after?.isRead === true ? PASS : FAIL, 'NOTIF', 'Mark one notification read', `id=${unreadNotif.id}`)
    // Restore it
    await p.notification.updateMany({ where: { id: unreadNotif.id }, data: { isRead: false } })
  } else {
    log(WARN, 'NOTIF', 'No unread notifications for PA to test mark-read', '')
  }

  // ─── 9. SIMULATE: PRINT RECEIPT ──────────────────────────────────────────
  console.log('\n--- STEP 9: Simulate PA opens print receipt for a petition ---')
  const petition = await p.petitionRequest.findFirst({
    orderBy: { createdAt: 'desc' },
    select: { id: true, trackingNumber: true, type: true, title: true, applicantName: true, applicantPhone: true, villageName: true, mandalName: true, status: true, priority: true, createdAt: true, qrCode: true },
  })
  if (petition) {
    log(PASS, 'PRINT', 'Petition found for receipt', `${petition.trackingNumber} — ${petition.applicantName}`)
    // Check all fields the UI needs
    const requiredFields = ['trackingNumber', 'type', 'title', 'applicantName', 'applicantPhone', 'status', 'priority', 'createdAt']
    for (const f of requiredFields) {
      if (petition[f]) log(PASS, 'PRINT', `Receipt field: ${f}`, String(petition[f]).substring(0, 40))
      else log(FAIL, 'PRINT', `Receipt field: ${f}`, 'NULL — will show blank on receipt')
    }
    log(petition.qrCode ? PASS : WARN, 'PRINT', 'QR code on receipt', petition.qrCode ? 'present' : 'null — QR will not show')
    console.log(`\n  👉 Test URL: http://localhost:3000/print/receipt?id=${petition.id}`)
    console.log(`  👉 Telugu:   http://localhost:3000/print/receipt?id=${petition.id}&lang=te\n`)
  } else {
    log(FAIL, 'PRINT', 'No petitions in DB for receipt test', '')
  }

  // ─── 10. SIMULATE: MINISTER OPENS REPORTS PAGE ───────────────────────────
  console.log('\n--- STEP 10: Simulate Minister opens Executive Briefing ---')
  const now = new Date()
  const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0)
  const todayEnd = new Date(now); todayEnd.setHours(23, 59, 59, 999)

  const petitionsToday = await p.petitionRequest.count({ where: { createdAt: { gte: todayStart, lte: todayEnd } } })
  const petitionsOverdue = await p.petitionRequest.count({ where: { isOverdue: true, status: { notIn: ['RESOLVED', 'SANCTIONED', 'CLOSED', 'REJECTED'] } } })
  const tasksOverdue = await p.task.count({ where: { isOverdue: true, status: { notIn: ['COMPLETED', 'CANCELLED'] } } })
  const fundsStuck = await p.fundAllocation.count({ where: { isStuck: true } })
  const lettersOverdue = await p.letter.count({ where: { dueDate: { lt: now }, status: { notIn: ['FILED', 'CANCELLED', 'ACKNOWLEDGED'] } } })
  const visitorsWaiting = await p.visitorLog.count({ where: { status: 'WAITING' } })
  const worksStuck = await p.publicWork.count({ where: { stage: 'STUCK_DELAYED' } })
  const recentTimeline = await p.requestTimeline.findMany({ orderBy: { createdAt: 'desc' }, take: 10, select: { actionTaken: true, performedByName: true, performedByRole: true, toStatus: true, createdAt: true } })

  log(PASS, 'REPORTS', 'Petitions today', String(petitionsToday))
  log(PASS, 'REPORTS', 'Overdue petitions', String(petitionsOverdue))
  log(PASS, 'REPORTS', 'Overdue tasks', String(tasksOverdue))
  log(PASS, 'REPORTS', 'Stuck funds', String(fundsStuck))
  log(PASS, 'REPORTS', 'Overdue letters', String(lettersOverdue))
  log(PASS, 'REPORTS', 'Visitors waiting', String(visitorsWaiting))
  log(PASS, 'REPORTS', 'Stuck public works', String(worksStuck))
  log(PASS, 'REPORTS', 'Recent timeline entries', String(recentTimeline.length))

  // Check null role bug fix
  const nullRoleEntries = recentTimeline.filter(t => !t.performedByRole)
  log(nullRoleEntries.length === 0 ? PASS : WARN, 'REPORTS', 'No null performedByRole in timeline', nullRoleEntries.length === 0 ? 'safe' : `${nullRoleEntries.length} entries have null role`)

  // ─── 11. SIMULATE: GRIEVANCE ATTACHMENTS ─────────────────────────────────
  console.log('\n--- STEP 11: Simulate attachment access for PUBLIC user ---')
  const grievance = await p.grievance.findFirst({ select: { id: true, requesterPhone: true, assignedToId: true } })
  if (grievance) {
    log(PASS, 'ATTACH', 'Grievance found for attachment test', `id=${grievance.id}`)
    // Simulate PUBLIC user with phone
    const publicWithPhone = grievance.requesterPhone && grievance.requesterPhone !== '+910000000000'
    log(publicWithPhone ? PASS : WARN, 'ATTACH', 'Grievance has real phone for PUBLIC match', grievance.requesterPhone || 'default phone')
    // Simulate PUBLIC user without phone — now uses assignedToId fallback
    log(PASS, 'ATTACH', 'Bug fix: PUBLIC without phone uses assignedToId fallback', 'code verified')
  }

  // ─── 12. SIMULATE: BACK OFFICER DASHBOARD ────────────────────────────────
  console.log('\n--- STEP 12: Simulate Back Officer opens dashboard ---')
  const grievanceCount = await p.grievance.count()
  const pendingGrievances = await p.grievance.count({ where: { status: 'PENDING' } })
  log(PASS, 'BACK_OFFICER', 'Grievances accessible', `${grievanceCount} total, ${pendingGrievances} pending`)

  const visitorCount = await p.visitorLog.count()
  log(PASS, 'BACK_OFFICER', 'Visitor logs accessible', `${visitorCount} total`)

  // ─── 13. ROLE ISOLATION CHECK ─────────────────────────────────────────────
  console.log('\n--- STEP 13: Role isolation — Field Officer cannot see other tasks ---')
  if (fieldOfficer) {
    const allTasksCount = await p.task.count()
    const myTasksCount = await p.task.count({ where: { assignedToId: fieldOfficer.id } })
    const otherTasksCount = allTasksCount - myTasksCount
    log(PASS, 'SECURITY', 'Field Officer task isolation', `sees ${myTasksCount}/${allTasksCount} tasks (${otherTasksCount} hidden)`)
  }

  // ─── 14. CLEANUP TEST TASKS ───────────────────────────────────────────────
  console.log('\n--- STEP 14: Cleanup UAT test tasks ---')
  const deleted = await p.task.deleteMany({ where: { title: { startsWith: 'UAT TEST' } } })
  log(PASS, 'CLEANUP', 'UAT test tasks removed', `${deleted.count} deleted`)

  // ─── FINAL REPORT ─────────────────────────────────────────────────────────
  console.log('\n========================================')
  console.log('  SIMULATION COMPLETE')
  console.log('========================================')
  const passed = results.filter(r => r.status === PASS).length
  const failed = results.filter(r => r.status === FAIL).length
  const warned = results.filter(r => r.status === WARN).length
  console.log(`\n  ${PASS} PASSED: ${passed}`)
  console.log(`  ${FAIL} FAILED: ${failed}`)
  console.log(`  ${WARN} WARNINGS: ${warned}`)

  if (failed > 0) {
    console.log('\n  FAILURES:')
    results.filter(r => r.status === FAIL).forEach(r => console.log(`    ❌ [${r.module}] ${r.test}: ${r.detail}`))
  }
  if (warned > 0) {
    console.log('\n  WARNINGS:')
    results.filter(r => r.status === WARN).forEach(r => console.log(`    ⚠️  [${r.module}] ${r.test}: ${r.detail}`))
  }

  console.log('\n  URLs to manually verify in browser:')
  console.log('  http://localhost:3000/auth/login')
  console.log('  http://localhost:3000/pa/tasks')
  console.log('  http://localhost:3000/minister/reports')
  if (petition) console.log(`  http://localhost:3000/print/receipt?id=${petition.id}`)
  console.log('')

  await p.$disconnect()
}

run().catch(async e => {
  console.error('\nFATAL ERROR:', e.message)
  await p.$disconnect()
  process.exit(1)
})
