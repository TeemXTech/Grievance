# CTO RULEBOOK
# MINISTERIAL OFFICE MANAGEMENT SYSTEM
# Standards, Processes, and Non-Negotiables for Every Developer and Agent
# Version: 1.0 | August 2025

---

## PREAMBLE

This is a real production application used by a sitting Minister of the Telangana
State Government. Real citizens depend on it. Real petitions are tracked in it.
Real government decisions are made using data from it.

This rulebook exists because good intentions are not enough. Every developer,
every AI agent, every contractor, every intern who touches this codebase must
follow these rules without exception. The rules exist to protect the system,
protect the data, protect the citizens, and protect the team.

If you disagree with a rule, raise it. Do not silently ignore it.
If a rule is unclear, ask. Do not guess.
If a rule conflicts with a deadline, the rule wins. Deadlines can be extended.
Data breaches and broken production systems cannot be undone.

---

## PART 1 — THE GOLDEN RULES (MEMORISE THESE)

### Rule 1: Read Before You Write
Before modifying any file, read it. Before creating any file, check if one exists.
Use listDirectory and fsRead. Never assume a file does not exist. Never assume
you know what is in a file without reading it. This rule prevents 80% of all bugs.

### Rule 2: Auth on Every Route
Every API route handler must call getAuthUser() as its first statement.
If user is null, return 401. If role is wrong, return 403.
There are no exceptions. There are no "internal" routes that skip auth.
If a route needs to be public, it goes in PUBLIC_PATHS in middleware.ts.

### Rule 3: Never Expose Private Data
privateNotes, endorsementText, draftAnswerText, applicantAadhar, voterId, aadharLast4
are NEVER returned to BACK_OFFICER, FIELD_OFFICER, OFFICER, LOCAL_LEADER, or PUBLIC.
Call stripPrivateFields() before every response. This is not optional.
A data leak in a government system is a legal and political crisis.

### Rule 4: Every Write Needs a Timeline
When a PetitionRequest, PublicWork, Letter, FundAllocation, or AssemblyQuestion
changes status, a timeline entry MUST be created in the same database transaction.
performedByName and performedByRole come from the session, never from the request body.
This is the audit trail. It cannot be reconstructed after the fact.

### Rule 5: Sequence Numbers Need Transactions
Any code that generates a reference number (GRV-YYYY-NNNN, REQ-TYPE-YYYY-NNNN, etc.)
MUST use prisma.$transaction wrapping the findFirst + create together.
Without the transaction, two concurrent requests will generate the same number.
This has already caused bugs. It is fixed. Do not revert it.

### Rule 6: Sanitize All Inputs
Every string field from a request body must go through sanitizeInput() from
lib/input-sanitizer.ts before being written to the database.
SQL injection is prevented by Prisma. XSS is prevented by sanitizeInput.
Both protections must be active. Neither is optional.

### Rule 7: Audit Every Sensitive Write
CREATE, UPDATE, DELETE, STATUS_CHANGE, APPROVE, DISPATCH on any major entity
must call createAuditLog() from lib/audit-log.ts.
The audit log is immutable. There is no DELETE handler on /api/audit-logs.
This is a legal requirement for a government system.

### Rule 8: Schema is the Source of Truth
prisma/schema.prisma defines all data models. If a field does not exist in the
schema, it does not exist in the system. Never add fields to API responses that
are not in the schema. Never create a new model without updating the schema first.
After any schema change: run npx prisma generate, create a migration, update seed.

### Rule 9: Never Hardcode
Never hardcode user names ("PA Srinivas"), user IDs ("1"), role strings outside
the Role enum, or location names ("Manthani", "Bittupalli"). All of these must
come from the database or from the authenticated session. Hardcoded values break
when the real data changes and create security vulnerabilities.

### Rule 10: Preserve Everything
Zero tolerance for deleting working code. If you are replacing something, comment
the old code with // LEGACY until it is confirmed safe to remove. Never rename
existing API routes. Never rename existing database columns. Additive changes only
unless explicitly instructed otherwise by the CTO.

---

## PART 2 — BEFORE YOU START ANY WORK

### The Pre-Work Checklist (Run Every Session)

```bash
# 1. Verify TypeScript is clean
npx tsc --noEmit
# Expected: no output, exit code 0

# 2. Verify build is clean
npm run build
# Expected: clean build, no errors

# 3. Verify tests are passing
npx playwright test
# Expected: 71/71 passing

# 4. Verify migrations are applied
npx prisma migrate status
# Expected: all migrations applied

# 5. Verify DB is reachable
node -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.$queryRaw\`SELECT 1\`.then(()=>console.log('DB OK')).finally(()=>p.$disconnect())"
# Expected: DB OK
```

If any of these fail, fix them before doing anything else. Do not add new features
on top of a broken foundation. This is not negotiable.

### The Pre-Work Scan

Before touching any file:
1. Run listDirectory on the relevant folder
2. Run fsRead on every file you will modify
3. Map what EXISTS vs what is MISSING
4. Only create new files if the feature is 100% absent
5. If something partially exists, enhance it in place

This prevents duplicate files, duplicate routes, and duplicate logic.
The codebase already has too many legacy files. Do not add more.

---

## PART 3 — CODE STANDARDS

### 3.1 API Route Structure (Follow This Exactly)

Every API route must follow this exact structure, in this exact order:

```typescript
import { NextRequest, NextResponse } from "next/server"
import { getAuthUser } from "@/lib/auth-middleware"
import { prisma } from "@/lib/prisma"
import { sanitizeInput } from "@/lib/input-sanitizer"
import { createAuditLog } from "@/lib/audit-log"

export async function GET(req: NextRequest) {
  // Step 1: Auth — always first, no exceptions
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  // Step 2: Role check
  if (!["MINISTER", "PA", "ADMIN"].includes(user.role))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  // Step 3: Parse and sanitize inputs
  const { searchParams } = new URL(req.url)
  const search = sanitizeInput(searchParams.get("search") || "")

  // Step 4: Database query
  const data = await prisma.someModel.findMany({ where: { ... } })

  // Step 5: Strip private fields for lower roles
  const canSeePrivate = ["MINISTER", "PA", "ADMIN"].includes(user.role)
  const result = canSeePrivate ? data : data.map(d => ({ ...d, privateNotes: undefined }))

  // Step 6: Return
  return NextResponse.json({ success: true, data: result })
}

export async function POST(req: NextRequest) {
  // Step 1: Auth
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  // Step 2: Role check (write roles are usually more restrictive)
  if (!["PA", "ADMIN"].includes(user.role))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  // Step 3: Parse body
  const body = await req.json()

  // Step 4: Sanitize all string inputs
  const title = sanitizeInput(body.title || "")
  const description = sanitizeInput(body.description || "")
  // ... all string fields

  // Step 5: Validate required fields
  if (!title || !description)
    return NextResponse.json({ error: "title and description are required" }, { status: 400 })

  // Step 6: Database write (with $transaction if generating a sequence number)
  const record = await prisma.$transaction(async (tx) => {
    const last = await tx.someModel.findFirst({
      where: { referenceNumber: { startsWith: prefix } },
      orderBy: { referenceNumber: "desc" }
    })
    const seq = last ? parseInt(last.referenceNumber.split("-").pop()!, 10) + 1 : 1
    const referenceNumber = `${prefix}${String(seq).padStart(4, "0")}`

    const created = await tx.someModel.create({ data: { referenceNumber, title, ... } })

    // Timeline entry in same transaction
    await tx.someTimeline.create({
      data: {
        someModelId: created.id,
        toStatus: created.status,
        actionTaken: "Record created",
        performedByName: user.name,
        performedByRole: user.role,
      }
    })

    return created
  })

  // Step 7: Audit log (outside transaction — non-critical if it fails)
  await createAuditLog({
    action: "CREATE",
    entityType: "SOME_MODEL",
    entityId: record.id,
    userId: user.id,
    newValues: { referenceNumber: record.referenceNumber },
  })

  return NextResponse.json({ success: true, data: record }, { status: 201 })
}
```

### 3.2 Naming Conventions

| Thing | Convention | Example |
|-------|-----------|---------|
| API routes | kebab-case folders | app/api/party-workers/route.ts |
| React components | PascalCase | GovSidebar.tsx |
| Utility functions | camelCase | getAuthUser(), sanitizeInput() |
| Database models | PascalCase (Prisma) | PetitionRequest, PublicWork |
| CSS classes | gov-* prefix for custom | gov-card, gov-header |
| Environment variables | SCREAMING_SNAKE_CASE | GEMINI_API_KEY |
| Reference numbers | UPPERCASE-YYYY-NNNN | GRV-2025-0042 |

### 3.3 TypeScript Standards

- Strict mode is on. Do not add @ts-ignore or @ts-nocheck without CTO approval.
- All API route parameters must be typed.
- All Prisma query results must use the generated types.
- No `any` type unless absolutely unavoidable and commented with why.
- Run `npx tsc --noEmit` before every commit. Zero errors is the standard.

### 3.4 Database Standards

- Never use raw SQL when Prisma can do it.
- Never use prisma.executeRaw for writes — only for complex read aggregations.
- Always use select to limit returned fields — never return passwordHash.
- Always use $transaction for: sequence number generation, multi-table writes
  that must be atomic, any operation where partial failure is unacceptable.
- Never use prisma.migrate.dev on production. Use prisma.migrate.deploy.
- After any schema change: npx prisma generate, create migration, update seed.

### 3.5 Frontend Standards

- All data fetches use relative URLs: fetch("/api/...") not fetch("http://localhost:3000/api/...")
- All fetches include credentials: fetch("/api/...", { credentials: "include" })
- All pages use useSession() for user data — never hardcode user names or roles
- All write buttons are gated: const canWrite = ["PA", "ADMIN"].includes(session?.user?.role)
- All data tables have loading skeleton states
- All errors show toast notifications, not console.log
- Use gov-* CSS classes for government design system consistency
- Use shadcn/ui components — do not introduce new UI libraries

---

## PART 4 — WHAT YOU MUST NEVER DO

These are absolute prohibitions. Violating any of these requires an immediate
rollback and a post-mortem.

### Never Do These in Code
1. Skip getAuthUser() on any API route
2. Return privateNotes, endorsementText, applicantAadhar, voterId to lower roles
3. Use findFirst + create for sequence numbers without $transaction
4. Hardcode user names, IDs, or roles ("PA Srinivas", "1", "admin@bypass.com")
5. Use the backend/, web/, v0-new/, v0-project/ folders
6. Create a new Prisma model without updating schema.prisma first
7. Add a new API route without auth
8. Write to the database without sanitizing string inputs first
9. Delete from the AuditLog table (there is no DELETE handler — keep it that way)
10. Use prisma migrate dev on production

### Never Do These in Git
11. Commit .env to git (it is in .gitignore — keep it there)
12. Commit credentials, API keys, or secrets of any kind
13. Force-push to main without CTO approval
14. Merge a PR that has failing TypeScript or failing tests

### Never Do These in Architecture
15. Rename existing API routes (clients depend on them)
16. Rename existing database columns (migrations are destructive)
17. Change the Role enum values (hardcoded in middleware ROLE_ROUTES)
18. Add a new UI library without CTO approval (we use shadcn/ui + Tailwind)
19. Add a new state management library (we use React hooks only — no Redux, no Zustand)
20. Create a separate backend service (this is a monolith by design)

### Never Do These in Testing
21. Delete existing test cases
22. Create a new test file when an existing one covers the same concern
23. Add test-*.js files to the project root
24. Merge code that breaks existing tests

---

## PART 5 — THE DEVELOPMENT WORKFLOW

### 5.1 Starting a New Feature

1. Read the relevant docs first:
   - docs/02-database.md — does the schema support this feature?
   - docs/04-api-reference.md — does the API already exist?
   - docs/05-feature-flows.md — is the flow already documented?

2. Run the pre-work checklist (Part 2 above)

3. Check if the feature partially exists:
   - listDirectory on the relevant app/api/ folder
   - listDirectory on the relevant app/ UI folder
   - fsRead on any existing files

4. If the feature is 100% absent, create it. If it partially exists, enhance it.

5. Follow the API route structure (Part 3.1)

6. Write the feature

7. Run npx tsc --noEmit — must be zero errors

8. Run npx playwright test — must be 71/71 (or more if you added tests)

9. Run npm run build — must be clean

10. Document what you built in the relevant docs file

### 5.2 Fixing a Bug

1. Read the error message carefully before touching anything

2. Identify the exact file and line causing the issue

3. Read the file before modifying it

4. Make the minimal change that fixes the bug

5. Do not refactor unrelated code while fixing a bug

6. Run the full test suite after the fix

7. If the fix changes behaviour that other code depends on, check those files too

### 5.3 Schema Changes

Schema changes are the highest-risk operation in this codebase.
They require CTO approval before proceeding.

Process:
1. Propose the change in writing (what field/model, why it is needed)
2. Get CTO approval
3. Update prisma/schema.prisma
4. Run: npx prisma migrate dev --name "describe_your_change"
5. Run: npx prisma generate
6. Update seed files if the new field is required
7. Update relevant API routes
8. Update relevant docs (docs/02-database.md)
9. Run full test suite

Never:
- Add a field that duplicates an existing field
- Remove a field that existing code uses
- Rename a field (add new, migrate data, deprecate old)
- Change a field type without a migration

### 5.4 Deploying to Production

1. Run npm run build — must be clean
2. Run npx tsc --noEmit — must be zero errors
3. Run npx playwright test — must be 71/71
4. Run npx prisma migrate status — all migrations must be applied
5. Check .env has all required production values
6. Run npx prisma migrate deploy on production database
7. Deploy application
8. Verify GET /api/assistant/health returns healthy
9. Verify login works with a test account
10. Verify one end-to-end flow manually (create a grievance, check it appears)

---

## PART 6 — TEAM ROLES AND RESPONSIBILITIES

### CTO / Lead Architect
- Owns the architecture decisions
- Approves all schema changes
- Approves all new dependencies
- Reviews all changes to middleware.ts and lib/auth-middleware.ts
- Maintains this rulebook
- Final say on any technical dispute

### Senior Full-Stack Developer
- Implements new features end-to-end (schema → API → UI)
- Reviews code before it goes to production
- Ensures all new code follows the patterns in Part 3
- Writes and maintains Playwright tests
- Updates documentation when features change

### Backend Developer
- Implements API routes following the structure in Part 3.1
- Writes Prisma queries — no raw SQL for writes
- Ensures all routes have auth, sanitization, and audit logs
- Does not touch frontend code without coordination

### Frontend Developer
- Implements UI pages following the standards in Part 3.5
- Uses shadcn/ui components and gov-* CSS classes
- Does not call APIs directly — uses the hooks in hooks/use-api.ts
- Does not hardcode user data — uses useSession()

### DevOps / Infrastructure
- Manages .env files (never commits them)
- Manages AWS resources (RDS, S3, EC2)
- Manages SSL certificates and domain configuration
- Runs database migrations on production
- Sets up and monitors the overdue cron job
- Manages backup strategy for PostgreSQL

### QA / Tester
- Runs the Playwright test suite before every deployment
- Tests new features manually with all relevant roles
- Documents any bugs found with exact reproduction steps
- Does not fix bugs — reports them to the developer

### AI Agent (Amazon Q or similar)
- Follows all rules in this document without exception
- Reads files before modifying them (Rule 1)
- Never creates duplicate files or routes
- Never removes working code
- Runs npx tsc --noEmit after every change
- Asks before touching middleware.ts, schema.prisma, or auth files
- Asks before any change that affects more than 3 files simultaneously
- Updates documentation when features change

---

## PART 7 — SECURITY STANDARDS

### 7.1 Authentication
- Passwords hashed with bcrypt cost factor 12 — never lower
- JWT sessions expire after 8 hours — never extend without CTO approval
- NEXTAUTH_SECRET must be a strong random string — generate with scripts/generate-secrets.cjs
- mustChangePassword flag forces password change on next login
- MINISTER role accounts can only be created via seed — never via /api/users

### 7.2 Authorization
- Every API route checks role before doing anything
- Role checks use exact string matching against the Role enum
- Never use >= or <= for role comparison — use explicit arrays
- FIELD_OFFICER is geo-scoped — they see only their assigned mandals/villages
- PUBLIC role can only submit and track their own grievances

### 7.3 Data Protection
- Never return passwordHash in any API response
- Never log sensitive data (Aadhar, voter ID, phone numbers) to console
- Private fields are stripped at the API layer, not the UI layer
- File uploads are validated for MIME type and size before storage
- All file URLs use UUIDs — never expose original filenames in URLs

### 7.4 Infrastructure Security
- .env is in .gitignore — verify this before every commit
- Production database uses a dedicated user with least-privilege (not postgres superuser)
- S3 bucket is private — files are accessed via signed URLs or through the API
- Rate limiting is active on the login endpoint
- Security headers are set on every response by middleware.ts

### 7.5 Incident Response
If a security incident is suspected:
1. Do not try to fix it silently
2. Notify the CTO immediately
3. Do not delete logs or audit records
4. Document exactly what happened and when
5. The AuditLog table is the first place to look

---

## PART 8 — DOCUMENTATION STANDARDS

### 8.1 What Must Be Documented

Every new feature must update at least one of these files:
- docs/02-database.md — if a new model or field was added
- docs/04-api-reference.md — if a new API route was added
- docs/05-feature-flows.md — if a new end-to-end flow was implemented
- docs/07-deployment.md — if a new environment variable was added
- docs/08-master-system-report.md — if the module status changed

### 8.2 Documentation Rules

- Update docs in the same commit as the code change
- Never leave a TODO in docs without a ticket or issue number
- Never document something that does not exist yet as if it exists
- Use present tense: "The route returns..." not "The route will return..."
- Include the exact API route, method, auth requirements, and response shape

### 8.3 The docs/ Folder Structure

```
docs/
├── 01-architecture.md          System architecture and tech stack
├── 02-database.md              All Prisma models and fields
├── 03-auth-and-roles.md        Auth flow and role hierarchy
├── 04-api-reference.md         Every API route
├── 05-feature-flows.md         End-to-end feature flows
├── 06-whatsapp-intake.md       WhatsApp integration details
├── 07-deployment.md            Deployment and environment setup
├── 08-master-system-report.md  Master report — all stakeholder views
├── 09-founder-vision.md        Founder's vision — technical and non-technical
├── 10-cto-rulebook.md          THIS FILE — standards and processes
├── AGENT_HANDOVER.md           Handover prompt for new agents/developers
├── FORENSIC_AUDIT_REPORT.md    Independent audit findings
└── README.md                   Index of all docs
```

---

## PART 9 — THE PAUSE AND ASK RULE

Stop what you are doing and ask the CTO before proceeding if ANY of these are true:

1. The change touches prisma/schema.prisma (migration required)
2. The change touches middleware.ts (auth and routing for entire app)
3. The change touches lib/auth-middleware.ts (getAuthUser, stripPrivateFields)
4. The change touches lib/auth-options.ts (NextAuth configuration)
5. The change affects more than 3 files simultaneously
6. The requirement is ambiguous or contradicts existing architecture
7. You are about to create a new top-level folder
8. You are about to add a new npm dependency
9. You are about to change the Role enum
10. You are about to delete any file or folder

Silence is not an option. Asking is always the right move.
A 5-minute conversation prevents a 5-hour rollback.

---

## PART 10 — QUALITY GATES

Nothing goes to production without passing all of these:

| Gate | Command | Required Result |
|------|---------|----------------|
| TypeScript | npx tsc --noEmit | Zero errors |
| Build | npm run build | Clean build |
| Tests | npx playwright test | 71/71 passing (or more) |
| Migrations | npx prisma migrate status | All applied |
| Lint | npm run lint | Zero errors |

These are not suggestions. They are gates. If any gate fails, the deployment stops.
The developer who broke the gate fixes it before anyone else can deploy.

---

## PART 11 — THE TECH STACK (DO NOT CHANGE WITHOUT CTO APPROVAL)

| Layer | Technology | Version | Why |
|-------|-----------|---------|-----|
| Framework | Next.js App Router | 14.x | Monolith, SSR, API routes in one |
| Language | TypeScript | 5.9 | Type safety, catches bugs at compile time |
| Database | PostgreSQL | 15+ | Relational, ACID, government-grade |
| ORM | Prisma | 5.x | Type-safe queries, migration history |
| Auth | NextAuth v4 JWT | 4.x | Battle-tested, Next.js native |
| UI Components | shadcn/ui + Radix UI | latest | Accessible, composable, no lock-in |
| Styling | Tailwind CSS | 3.x | Utility-first, consistent design system |
| AI | Google Gemini | latest | Best for Indian languages |
| Testing | Playwright | 1.x | Real browser e2e tests |
| Password | bcryptjs cost 12 | 2.x | Industry standard for government |
| Mobile | Flutter | latest | Native iOS + Android from one codebase |

Do not introduce: Redux, Zustand, React Query (already have TanStack), Axios (use fetch),
Mongoose, Sequelize, Prisma alternatives, OpenAI (use Gemini), React Native (use Flutter),
Express (use Next.js API routes), NestJS (legacy — do not use).

---

## PART 12 — LEGACY CODE POLICY

The following folders and files are LEGACY. Do not use them. Do not modify them.
Do not copy code from them. They exist only because deleting them requires CTO sign-off.

| Path | Status | Reason |
|------|--------|--------|
| backend/ | LEGACY | NestJS backend — superseded by Next.js API routes |
| web/ | LEGACY | Old Next.js frontend — superseded by root app |
| v0-new/ | LEGACY | v0 prototype — never used in production |
| v0-project/ | LEGACY | v0 prototype — never used in production |
| lib/db.js | LEGACY | Raw pg client — superseded by Prisma |
| lib/db.ts | LEGACY | Raw pg client — superseded by Prisma |
| lib/ollama.ts | LEGACY | Ollama AI — superseded by Gemini |
| lib/ollama.js | LEGACY | Ollama AI — superseded by Gemini |
| prisma/seed*.ts (multiple) | LEGACY | Only seed-demo.js and seed-modules.js are active |
| app/bypass-login/ | LEGACY | Redirect-only dead code |
| app/demo-login/ | LEGACY | Redirect-only dead code |
| app/debug-login/ | LEGACY | Redirect-only dead code |
| app/test-login/ | LEGACY | Redirect-only dead code |
| test-*.js (root) | LEGACY | Ad-hoc test scripts — use Playwright instead |

---

## PART 13 — CURRENT KNOWN ISSUES (OPEN)

These are known issues that have not been fixed yet. Do not work around them.
Fix them properly or leave them for the assigned developer.

| # | Issue | Severity | Owner | Status |
|---|-------|----------|-------|--------|
| 1 | GEMINI_API_KEY invalid (starts AQ.Ab, needs AIza) | HIGH | Infrastructure | OPEN |
| 2 | WHATSAPP_PROVIDER=stub — no real sends | HIGH | Infrastructure | OPEN |
| 3 | No S3 configured — files lost on restart | HIGH | Infrastructure | OPEN |
| 4 | No HTTPS — localhost only | HIGH | Infrastructure | OPEN |
| 5 | No production database | HIGH | Infrastructure | OPEN |
| 6 | Default passwords not rotated | HIGH | Admin | OPEN |
| 7 | Rate limiter is in-memory (not Redis) | MEDIUM | Backend | OPEN |
| 8 | No CSRF protection on state-changing routes | MEDIUM | Backend | OPEN |
| 9 | tasks table has 0 rows | MEDIUM | Data | OPEN |
| 10 | pollingBooths/households/citizens minimal | MEDIUM | Data | OPEN |
| 11 | Document management ~40% complete | MEDIUM | Frontend | OPEN |
| 12 | Flutter app not integrated with backend | MEDIUM | Mobile | OPEN |
| 13 | No multi-language UI (Telugu/Urdu) | LOW | Frontend | OPEN |
| 14 | VoiceIntake.tsx not wired to any page | LOW | Frontend | OPEN |
| 15 | No bulk PDF/Excel export | LOW | Backend | OPEN |

---

## PART 14 — ESCALATION PATH

When something goes wrong in production:

1. First: Check the AuditLog table — it records every action
2. Second: Check application logs (logs/ folder)
3. Third: Check PostgreSQL logs (local_pgdata/server.log)
4. Fourth: Check the Playwright test suite — run it to identify regressions
5. Fifth: Notify the CTO with: what broke, when it broke, what changed recently

For data issues (wrong data, missing data):
- Never manually edit the database without CTO approval
- Use the admin dashboard or API routes to correct data
- Every correction must be auditable

For security incidents:
- Do not try to fix silently
- Notify CTO immediately
- Preserve all logs
- Do not delete anything

---

*CTO Rulebook — Version 1.0 — August 2025*
*This document is the law of this codebase.*
*It supersedes any verbal instruction, any shortcut, any deadline pressure.*
*When in doubt, read Rule 1: Read Before You Write.*
