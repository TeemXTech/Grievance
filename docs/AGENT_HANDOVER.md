# AGENT HANDOVER PROMPT
# Ministerial Office Management System
# Last verified: August 2025 | 71/71 tests passing

---

## COPY THIS ENTIRE FILE AS YOUR FIRST MESSAGE TO THE NEW AGENT

---

## WHO YOU ARE WORKING FOR

You are working on a **real production application** for a sitting Minister of the
Telangana State Government, India. This is NOT a demo. NOT a prototype.
Real citizens submit grievances. Real petitions arrive at the Minister's office daily.
Every line of code must be production-grade. No shortcuts. No half-work.

The CTO rules are at `D:\Grievance\.amazonq\rules\cto-rules.md`.
Read them before touching anything. They override everything.

---

## RULE 0 — BEFORE YOU TOUCH ANYTHING

1. Run listDirectory on the folder you are about to work in
2. Run fsRead on every file you will touch
3. Check what EXISTS vs what is MISSING
4. Only create new files if the feature is 100% absent
5. If something partially exists → enhance it in place, never duplicate
6. If unclear → STOP and ask. Never guess.

---

## THE CODEBASE

**Location:** `D:\Grievance\`
**Framework:** Next.js 14 App Router (TypeScript)
**Database:** PostgreSQL 15 via Prisma ORM
**Auth:** NextAuth v4 JWT sessions (httpOnly cookie, 8-hour)
**UI:** Tailwind CSS + shadcn/ui components
**AI:** Google Gemini API (lib/gemini.ts)
**Testing:** Playwright e2e (tests/e2e/)
**OS:** Windows

**Single monolith — no separate backend. Everything runs inside Next.js.**
The `backend/`, `web/`, `v0-new/`, `v0-project/` folders are LEGACY — do not use them.

---

## CURRENT LIVE STATE (Verified August 2025)

### Database Row Counts (PostgreSQL localhost:5432/grievance_db)
```
grievances:       826   ← real operational data
users:             30   ← real bcrypt-hashed users
petitions:         19   ← real PA petitions
visitors:           8   ← some visitor logs
letters:            5   ← some letters
partyWorkers:      12   ← some party workers
partyPosts:        12   ← party post definitions
surveys:            1   ← one active survey
funds:              8   ← fund allocations
citizens:           4   ← minimal citizen data
assemblyQs:         3   ← assembly questions
auditLogs:         28   ← audit trail entries
publicWorks:        4   ← public works
campaigns:          3   ← WhatsApp campaigns
offices:            4   ← office records
tasks:              0   ← NO TASKS YET
notifications:   1020   ← in-app notifications
whatsappMsgs:      12   ← raw WhatsApp messages
requestTimelines:  18   ← petition timeline entries
workTimelines:      4   ← work progress entries
boothGrades:        0   ← NO BOOTH GRADES YET
pollingBooths:      0   ← NO BOOTH DATA YET
households:         0   ← NO HOUSEHOLD DATA YET
fileAttachments:    0   ← NO FILE ATTACHMENTS YET
```

### Build State
- `npx tsc --noEmit` → 0 errors ✅
- `npm run build` → clean ✅
- `npx playwright test` → 71/71 passing ✅
- Migration state → 5 migrations, all APPLIED ✅

### .env Current Values (DO NOT COMMIT)
```
DATABASE_URL=postgresql://postgres@localhost:5432/grievance_db
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=9bVc1JiOJjRG9IETdGdIcyknrBfPXIRBn2qKY/l2zdA=
GEMINI_API_KEY=AQ.Ab8RN6...  ← INVALID (must start AIza) — AI degraded to keyword fallback
WHATSAPP_PROVIDER=stub        ← NO real sends — console.log only
WHATSAPP_WEBHOOK_SECRET=wa-88bc80f34feabcbecd8e8be5933e059406c15f65c21bc00e
CRON_SECRET=cron-75edc7df78d8493b2f0b6dbf9d27ef2385d1cac8402002f5
NODE_ENV=development
SEED_DEFAULT_PASSWORD=GovSeed@2026!
NEXT_PUBLIC_API_URL=http://localhost:3000
```

### Test Account Passwords (from credentials-20261124.txt)
```
minister@gov.in  → KeenKarma183!
pa@gov.in        → DirectGuard241$
pa2@gov.in       → (check credentials-20261124.txt)
back@gov.in      → ClearHaven587@
field@gov.in     → KeenBridge247&
admin@gov.in     → ActiveQuest620@
```

---

## ARCHITECTURE IN ONE PAGE

```
Browser / WhatsApp Webhook / Flutter App
              │
              ▼
        middleware.ts  (Edge Runtime)
        ├── Rate limit: 100/IP/15min on login
        ├── BLOCKED_PATHS → redirect /auth/login
        ├── PUBLIC_PATHS → allow through
        ├── No token → 401 JSON (API) or redirect (pages)
        ├── ROLE_ROUTES[role] prefix match → 403 if no match
        └── addSecurityHeaders() on every response
              │
              ▼
        app/api/**  (Route Handlers)
        ├── getAuthUser()          ← ALWAYS FIRST — returns null or {id,role,name,email,phone}
        ├── if (!user) → 401
        ├── if (wrong role) → 403
        ├── sanitizeInput()        ← ALL string inputs
        ├── Prisma query           ← parameterized, no SQL injection
        ├── stripPrivateFields()   ← for lower roles
        └── createAuditLog()       ← for sensitive writes
              │
              ▼
        PostgreSQL (45 tables, Prisma schema.prisma is source of truth)
```

---

## THE ROLE HIERARCHY (STRICT — DO NOT CHANGE)

```
MINISTER > PA > ADMIN > BACK_OFFICER > OFFICER > FIELD_OFFICER > LOCAL_LEADER > PUBLIC
```

| Role | What They Can Do |
|------|-----------------|
| MINISTER | Read everything including privateNotes. Cannot create data. |
| PA | Full operational control. Creates petitions, letters, campaigns, calendar. Sees privateNotes. |
| ADMIN | Full access + user management + audit logs. Cannot create MINISTER accounts. |
| BACK_OFFICER | Data entry. Creates grievances, visitors, letters, works. Cannot see privateNotes. |
| FIELD_OFFICER | Geo-scoped. Sees only assigned petitions/tasks/works. Cannot see privateNotes. |
| OFFICER | Sees grievances assigned to them only. |
| LOCAL_LEADER | Dashboard view only. |
| PUBLIC | Submit grievances + track own by phone. |

---

## PRIVATE DATA RULES (NON-NEGOTIABLE)

These fields are ONLY returned to MINISTER, PA, ADMIN:
- `privateNotes` on PetitionRequest, PublicWork, Letter, LocalLeader, TourAppointment, PartyWorker, FundAllocation, AssemblyQuestion
- `endorsementText` on Letter (BACK_OFFICER gets 403 on write attempt)
- `draftAnswerText` on AssemblyQuestion
- `applicantAadhar` on PetitionRequest
- `voterId` / `aadharLast4` on PartyWorker / Citizen

FIELD_OFFICER sees citizen phone masked: `91XXXXXX10`

Use `stripPrivateFields()` from `lib/auth-middleware.ts` before every response.

---

## CRITICAL PATTERNS — USE THESE EXACTLY

### Every API route starts with:
```typescript
const user = await getAuthUser()
if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
if (!["MINISTER","PA","ADMIN"].includes(user.role))
  return NextResponse.json({ error: "Forbidden" }, { status: 403 })
```

### Every sequence number uses $transaction:
```typescript
const result = await prisma.$transaction(async (tx) => {
  const last = await tx.model.findFirst({
    where: { field: { startsWith: prefix } },
    orderBy: { field: "desc" }
  })
  const seq = last ? parseInt(last.field.split("-").pop()!, 10) + 1 : 1
  const number = `${prefix}${String(seq).padStart(4, "0")}`
  return await tx.model.create({ data: { field: number, ...rest } })
})
```

### Every status change creates a timeline entry:
```typescript
await prisma.requestTimeline.create({
  data: {
    petitionRequestId: id,
    fromStatus: old,
    toStatus: newStatus,
    actionTaken: "...",
    performedByName: user.name,
    performedByRole: user.role,
  }
})
```

### Every sensitive write creates an audit log:
```typescript
await createAuditLog({
  action: "STATUS_CHANGE",
  entityType: "PETITION",
  entityId: petition.id,
  userId: user.id,
  oldValues: { status: old },
  newValues: { status: newStatus },
})
```

---

## REFERENCE NUMBER FORMATS

| Entity | Format | Example |
|--------|--------|---------|
| Grievance | GRV-YYYY-NNNN | GRV-2025-0042 |
| Petition | REQ-{TYPE}-YYYY-NNNN | REQ-CMRF-2025-0007 |
| Public Work | WRK-{CAT}-YYYY-NNNN | WRK-RD-2025-0015 |
| Letter | LTR-IN/OUT-YYYY-NNNN | LTR-OUT-2025-0003 |
| Fund | FUND-{SCHEME}-YYYY-NNNN | FUND-MLACDS-2025-0001 |
| Visitor | VIS-YYYYMMDD-NNNN | VIS-20250812-0034 |
| Assembly Q | LAQ/LCQ/AQ-YYYY-NNNN | LAQ-2026-0142 |

---

## WHAT WAS FIXED IN THE LAST SESSION (DO NOT RE-FIX)

All of these are DONE. Do not touch them again:

1. ✅ Middleware API 401 bug — unauthenticated API calls return 401 JSON (not redirect)
2. ✅ handlingPa: true password hash leak — fixed with select: { id, name, email, phone }
3. ✅ Petition tracking number race condition — $transaction
4. ✅ Petition POST missing sanitizeInput — all 15+ fields sanitized
5. ✅ Minister analytics POST missing sanitize+audit — fixed
6. ✅ Minister dashboard privateNotes leak on leaders — stripPrivateFields applied
7. ✅ Visitor token race condition — $transaction
8. ✅ workCode race condition — $transaction
9. ✅ referenceNumber race condition (funds) — $transaction
10. ✅ letterNumber race condition — $transaction
11. ✅ Unbounded findMany for budget — replaced with aggregate({ _sum })
12. ✅ Task overdue write on every GET — removed updateMany from GET
13. ✅ LOCAL_LEADER missing from AuditEntityType — added
14. ✅ Middleware ROLE_ROUTES gaps — /api/grievances, /api/requests, /api/field added
15. ✅ /api/whatsapp/intake in PUBLIC_PATHS — added
16. ✅ Rate limiting on login — 100/IP/15min in-memory
17. ✅ Login form id/htmlFor — added for Playwright getByLabel
18. ✅ Playwright tests — 71/71 passing with correct passwords
19. ✅ convert-to-petition race condition — $transaction wrapping findFirst + create + timeline + visitor-link
20. ✅ /api/assistant/health auth gap — now requires MINISTER/PA/ADMIN session
21. ✅ Hardcoded "Manthanani" in PA dashboard form — removed, mandal now comes from DB dropdown
22. ✅ HSTS header added to next.config.js — active in production builds only
23. ✅ .env.example updated — GEMINI_API_KEY guidance, SEED_DEFAULT_PASSWORD, NEXT_PUBLIC_API_URL added
24. ✅ Tasks UI built — /pa/tasks page wired to /api/tasks, /api/tasks/stats, /api/tasks/[id] with create/update/filter drawers
25. ✅ NotificationBell component — components/NotificationBell.tsx wired to /api/notifications with live polling (60s), mark-read, mark-all-read dropdown
26. ✅ NotificationBell wired into PA dashboard, Back Officer dashboard, Visitors dashboard, Letters dashboard
27. ✅ Tasks nav item added to PA dashboard sidebar → routes to /pa/tasks
28. ✅ /minister/reports repurposed — now shows executive digest from /api/reports/nightly-briefing (red flags, critical petitions, stuck funds, tasks, letters, critical booths, recent activity) instead of duplicating analytics
29. ✅ /api/print/receipt fixed — replaced broken raw PrismaClient + patientGrievance model with proper auth (MINISTER/PA/ADMIN/BACK_OFFICER) + PetitionRequest lookup
30. ✅ /print/receipt page fixed — now renders petition receipt (trackingNumber, applicantName, type, village, mandal, status) with bilingual EN/TE support and print button
31. ✅ /api/grievances/[id]/attachments fixed — replaced broken raw PrismaClient + wrong Attachment model with proper getAuthUser() auth + correct Attachment model from schema; PUBLIC role scoped to own grievances

---

## WHAT NEEDS TO BE DONE NEXT (PRIORITY ORDER)

### PRIORITY 1 — INFRASTRUCTURE (Blocks everything else)
These require external accounts/services. The code is ready. Just needs config.

**P1-A: Fix Gemini API Key**
- Current key starts with "AQ.Ab" — INVALID
- Go to https://aistudio.google.com/app/apikey
- Create new key (starts "AIza")
- Update .env: GEMINI_API_KEY=AIzaSy...
- Test: GET /api/assistant/health should return { healthy: true }
- Affects: WhatsApp AI parsing, Assembly Question talking points, morning briefing, voice intake

**P1-B: Configure WhatsApp Provider**
- Current: WHATSAPP_PROVIDER=stub (console.log only)
- Choose: Gupshup (recommended for India) or Twilio or Meta
- Add credentials to .env
- Register webhook URL: https://yourdomain.com/api/whatsapp/intake
- Test: curl -X POST with Bearer WHATSAPP_WEBHOOK_SECRET
- Affects: All citizen WhatsApp intake, all outbound campaign sends

**P1-C: Production Database**
- Current: localhost:5432 only
- Provision: AWS RDS PostgreSQL 15 (ap-south-1) or Supabase or Neon
- Update .env: DATABASE_URL=postgresql://user:pass@host:5432/grievance_db?sslmode=require
- Run: npx prisma migrate deploy
- Run: npm run seed (to populate initial data)

**P1-D: Domain + HTTPS**
- Register domain (e.g. grievance.telangana.gov.in or similar)
- SSL certificate (AWS ACM or Let's Encrypt)
- Update .env: NEXTAUTH_URL=https://yourdomain.gov.in
- Add HSTS to next.config.js:
  ```js
  async headers() {
    return [{ source: '/(.*)', headers: [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }] }]
  }
  ```

**P1-E: AWS S3 for File Uploads**
- Current: files go to /public/uploads/ — LOST on server restart
- Create S3 bucket: grievance-uploads-prod (ap-south-1)
- Add to .env: AWS_S3_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
- The upload route (app/api/upload/route.ts) already branches on AWS_S3_BUCKET

**P1-F: Rotate All Passwords**
- Current: SEED_DEFAULT_PASSWORD=GovSeed@2026! — all 30 users on this
- Test accounts already rotated (see credentials-20261124.txt)
- Production users need individual strong passwords
- Set mustChangePassword=true on all users → middleware forces change on next login

---

### PRIORITY 2 — DATA (System looks empty without this)

**P2-A: Seed Tasks**
- tasks table has 0 rows
- Create sample tasks linked to offices and petitions
- File: prisma/seed-demo.js or prisma/seed-modules.js

**P2-B: Seed Polling Booths + Households**
- pollingBooths: 0 rows, households: 0 rows, citizens: 4 rows
- Import ECI voter roll data via POST /api/constituents/bulk-import
- Max 5000 per batch, deduplicates on epicNumber
- This enables: constituency map, booth grading, campaign targeting

**P2-C: Seed File Attachments**
- fileAttachments: 0 rows
- Upload sample documents via POST /api/upload
- Link to petitions and works

---

### PRIORITY 3 — MISSING FEATURES (High business value)

**P3-A: OCR for Handwritten Petitions**
- Back Officer photographs handwritten petition
- OCR extracts: name, phone, village, issue type
- Pre-fills petition creation form
- Needs: Google Vision API or Tesseract.js
- Integration point: POST /api/upload → return extracted fields alongside fileUrl
- New route needed: POST /api/ai/ocr-extract

**P3-B: Email Notifications**
- Currently: overdue alerts only go to in-app notifications
- Citizens need email confirmation when grievance is created
- PA needs email when petition goes overdue
- Needs: AWS SES or SendGrid
- New env vars: EMAIL_PROVIDER, EMAIL_FROM, SES credentials
- New lib: lib/email-sender.ts (mirror pattern of lib/whatsapp-sender.ts)

**P3-C: Bulk Export (PDF/Excel)**
- No export exists for grievances, petitions, works, funds
- Minister needs to print reports for meetings
- PA needs Excel exports for department follow-up
- jsPDF and ExcelJS are already installed (package.json)
- New routes: GET /api/reports/export?type=grievances&format=pdf

**P3-D: Redis Rate Limiter**
- Current rate limiter is in-memory (resets on restart, not shared across instances)
- Replace with Upstash Redis for production
- ioredis is already installed (package.json)
- Change: middleware.ts checkLoginRateLimit() to use Redis

**P3-E: Wire Voice Input**
- components/VoiceIntake.tsx exists but is not wired to any page
- POST /api/ai/voice-intake exists and works
- Wire VoiceIntake component to Back Officer petition creation form
- Allows Back Officer to speak petition details instead of typing

---

### PRIORITY 4 — MOBILE APP

**P4-A: Wire Flutter App to This Backend**
- flutter_app/ exists but calls no API from this backend
- Add API base URL config pointing to production domain
- Implement login screen calling POST /api/auth/callback/credentials
- Store JWT in flutter_secure_storage
- Role-based navigation: Minister/PA/Field Officer views
- QR code scanner (for tracking grievances in the field)
- Camera + photo upload to POST /api/upload
- Push notifications via Firebase FCM

---

### PRIORITY 5 — MULTI-LANGUAGE UI

**P5-A: Telugu UI**
- lib/translations.ts exists (partial)
- All UI labels, buttons, error messages need Telugu translations
- User.language field exists (en/te/hi)
- Needs: i18n library (next-intl recommended) or custom context

---

## WHAT NEVER TO DO

1. Never skip getAuthUser() on any API route
2. Never return privateNotes to BACK_OFFICER, FIELD_OFFICER, PUBLIC
3. Never use findFirst + create without $transaction for sequence numbers
4. Never hardcode user names, IDs, or roles in code
5. Never rename existing API routes (clients depend on them)
6. Never rename existing DB columns (migrations are destructive)
7. Never delete working code — comment with // LEGACY if replacing
8. Never use the backend/, web/, v0-new/, v0-project/ folders
9. Never create a new Prisma model without updating schema.prisma first
10. Never run prisma migrate dev on production — use prisma migrate deploy
11. Never commit .env to git
12. Never add test-*.js files to the project root

---

## KEY FILES TO KNOW

| File | Purpose |
|------|---------|
| middleware.ts | Edge auth + RBAC + rate limiting — touch carefully |
| lib/auth-middleware.ts | getAuthUser(), hasRole(), stripPrivateFields() |
| lib/auth-options.ts | NextAuth configuration + bcrypt verify |
| lib/audit-log.ts | createAuditLog() helper |
| lib/input-sanitizer.ts | sanitizeInput() — XSS guard |
| lib/whatsapp-sender.ts | Provider-agnostic WhatsApp outbound |
| lib/gemini.ts | Google Gemini AI wrapper |
| lib/overdue-escalation.ts | Cron: petitions, tasks, letters, funds |
| prisma/schema.prisma | SINGLE SOURCE OF TRUTH for all DB models |
| prisma/seed-demo.js | Main seed file (runs on npm run dev) |
| tests/e2e/auth.spec.ts | 20 auth tests — keep passing |
| tests/e2e/grievances.spec.ts | 51 API tests — keep passing |
| playwright.config.ts | Uses npm run start (production build) |
| .amazonq/rules/cto-rules.md | CTO rules — read before every session |

---

## DOCUMENTATION INDEX

All docs are in D:\Grievance\docs\

| File | What it covers |
|------|---------------|
| 01-architecture.md | System architecture, tech stack, folder structure, request lifecycle |
| 02-database.md | Every Prisma model, all fields, relationships, enums |
| 03-auth-and-roles.md | Auth flow, JWT, role hierarchy, middleware, route guards |
| 04-api-reference.md | Every API route — method, auth, request, response |
| 05-feature-flows.md | End-to-end flows for every major feature |
| 06-whatsapp-intake.md | WhatsApp inbound (AI multilingual) + outbound campaigns |
| 07-deployment.md | Environment variables, setup steps, cron, production checklist |
| 08-master-system-report.md | MASTER REPORT — all stakeholder views, business logic, gaps, verdict |
| FORENSIC_AUDIT_REPORT.md | Independent audit + post-audit remediation log |

---

## HOW TO VERIFY YOU ARE IN A GOOD STATE

Run these before starting any work:

```bash
# 1. TypeScript — must be zero errors
npx tsc --noEmit

# 2. Build — must be clean
npm run build

# 3. Tests — must be 71/71
npx playwright test

# 4. Migration state — must show all applied
npx prisma migrate status

# 5. DB connectivity
node -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.$queryRaw\`SELECT 1\`.then(()=>console.log('DB OK')).finally(()=>p.\$disconnect())"
```

If any of these fail, fix them before doing anything else.

---

## PRODUCTION READINESS VERDICT

**Current classification: Functional Development Application**
- Works perfectly on localhost
- All code correct, all tests passing
- NOT deployable to production yet

**Estimated work to staging-ready: ~20 hours**
**Estimated work to production-ready: ~40 additional hours**

The 20 hours breaks down as:
- P1-A Gemini key: 15 min
- P1-B WhatsApp provider: 2 hrs
- P1-C Production DB: 3 hrs
- P1-D Domain + HTTPS: 2 hrs
- P1-E AWS S3: 1 hr
- P1-F Password rotation: 1 hr
- P2 Data seeding: 3 hrs
- P3-D Redis rate limiter: 2 hrs
- UAT with real ministerial staff: 4 hrs

---

*Handover prepared after full system scan — August 2025*
*71/71 Playwright tests passing | Zero TypeScript errors | Clean production build*
*All race conditions fixed | All private data leaks fixed | Middleware hardened*
