# MINISTERIAL OFFICE MANAGEMENT SYSTEM
# MASTER SYSTEM REPORT — ALL STAKEHOLDER VIEWS
# Generated: 2025-08 | Status: Production Hardening Phase

---

## PART 1 — WHAT THIS SYSTEM IS

This is a real, production-grade digital operations platform for a sitting Minister of the
Telangana State Government. It replaces paper-based petition slips, physical visitor registers,
manual letter tracking, and spreadsheet-based constituency work tracking.

It is NOT a demo. NOT a prototype. Every citizen who submits a grievance, every petition
that arrives at the Minister's office, every public work that is sanctioned — all of it
flows through this system.

---

## PART 2 — WHO USES THIS SYSTEM (ALL STAKEHOLDERS)

### 2.1 MINISTER (Executive Consumer)
- Reads the morning briefing dashboard every day
- Sees overdue petitions, stuck works, D-grade booths, today's visitors
- Reviews analytics: constituency health, category breakdowns, mandal-wise trends
- Reads AI-generated talking points for Assembly Questions
- Views private notes on sensitive petitions (only role that sees everything)
- Does NOT create data — consumes and decides
- Access: /minister/dashboard and all read APIs

### 2.2 PA — Personal Assistant (Primary Operator)
- Receives 200+ paper petitions daily at the office counter
- Digitises every petition into the system (POST /api/pa/petitions)
- Assigns petitions to departments and officials
- Manages the Minister's calendar and tour schedule
- Drafts and dispatches official letters
- Approves WhatsApp campaigns (two-key rule — approver ≠ creator)
- Manages visitor queue and converts visitors to petitions
- Tracks Assembly Questions through their lifecycle
- Sees private notes on all entities
- Access: /pa/dashboard and all write APIs except admin

### 2.3 BACK OFFICER (Data Entry Operator)
- Enters walk-in grievances at the office counter
- Registers visitors and prints tokens
- Enters public works, fund allocations, letters
- Processes WhatsApp messages that need manual review
- Cannot see privateNotes on any entity
- Cannot approve campaigns or letters
- Access: /back-officer/dashboard

### 2.4 FIELD OFFICER (Ground-Level Executor)
- Receives assigned petitions and tasks on their dashboard
- Updates petition status from the field (visited site, issue confirmed, etc.)
- Submits constituency survey responses with GPS coordinates
- Views public works in their assigned mandals/villages
- Cannot see privateNotes, voter IDs, Aadhar numbers
- Phone numbers of citizens are masked (91XXXXXX10)
- Access: /field-officer/dashboard

### 2.5 ADMIN (System Administrator)
- Creates and manages user accounts
- Views immutable audit logs (only role besides MINISTER)
- Full access to all modules
- Cannot create MINISTER role accounts (seed only)
- Access: /admin/dashboard

### 2.6 OFFICER (Department Officer)
- Sees grievances assigned to them
- Updates status and adds remarks
- Limited to /dashboard and grievance APIs

### 2.7 LOCAL LEADER (Sarpanch / MPTC / Ward Member)
- Dashboard view only
- Refers citizens to the Minister's office
- Their referrals are tracked on petitions (referredByLeaderId)

### 2.8 PUBLIC (Citizen)
- Submits grievances online at /dashboard
- Tracks their own grievances by phone number
- Receives WhatsApp acknowledgement with reference number
- No login required for QR tracking (/track/[qrCode])

---

## PART 3 — COMPLETE USER FLOWS (HOW EACH STAKEHOLDER USES THE SYSTEM)

### 3.1 Citizen submits a grievance via WhatsApp
1. Citizen sends WhatsApp message in any language (Telugu/Hindi/Urdu/English)
2. Provider webhook fires POST /api/whatsapp/intake with Bearer token
3. Gemini AI parses: language, category, priority, village, name, issue
4. System generates reference number GRV-YYYY-NNNN
5. Least-loaded BACK_OFFICER is auto-assigned
6. Grievance created with status ASSIGNED, intakeMethod WHATSAPP
7. Notification sent to assigned officer
8. Reply sent to citizen in their own script: "మీ ఫిర్యాదు నమోదైంది. రిఫరెన్స్: GRV-2026-0043"
9. If citizen sent a photo/document, it is stored as an Attachment

### 3.2 Citizen walks into the Minister's office
1. Back Officer registers visitor: POST /api/visitors → token VIS-YYYYMMDD-NNNN
2. Visitor waits with printed token
3. PA calls visitor in: PATCH /api/visitors/[id] { action: CHECK_IN }
4. Meeting happens, PA records outcome notes
5. PATCH /api/visitors/[id] { action: CHECK_OUT, outcomeNotes: "..." }
6. If petition needed: POST /api/visitors/[id]/convert-to-petition
7. Petition created with tracking number REQ-TYPE-YYYY-NNNN

### 3.3 PA processes a petition end-to-end
1. PA creates petition: POST /api/pa/petitions (all fields sanitized, $transaction)
2. Tracking number generated: REQ-CMRF-2026-0007
3. Timeline entry created: "Petition logged in PA Office"
4. PA assigns to department: PATCH /api/pa/petitions/[id] { assignedDepartment: "Revenue" }
5. Timeline entry: "Assigned to Revenue dept"
6. Field Officer visits site, updates status to UNDER_REVIEW
7. PA marks RESOLVED: timeline entry + resolvedAt timestamp
8. Audit log written for every status change

### 3.4 Minister's morning routine
1. Minister logs in → /minister/dashboard
2. GET /api/reports/nightly-briefing fires 16 parallel DB queries
3. Dashboard shows: overdue petitions, stuck works, today's visitors, D-grade booths
4. Red flags highlighted: "5 overdue petitions", "2 stuck funds", "3 D-grade booths"
5. Minister clicks into any item for full detail
6. GET /api/ai/morning-briefing returns bilingual briefing (English + Telugu)
7. Minister reviews Assembly Questions with AI talking points

### 3.5 Field Officer daily workflow
1. Field Officer logs in → /field-officer/dashboard
2. GET /api/field/assigned-tasks returns petitions + tasks + works for their mandals
3. Field Officer visits village, updates petition status
4. POST /api/field/update-status { petitionId, status: UNDER_REVIEW, remarks: "..." }
5. Field Officer collects survey responses with GPS
6. POST /api/surveys/[id]/responses { boothNumber, answers, latitude, longitude }

### 3.6 PA sends a bulk WhatsApp campaign
1. PA creates campaign: POST /api/campaigns { messageTemplate, segmentQuery }
2. System counts matching citizens with whatsappOptIn: true → recipientCount
3. PA submits for approval: PATCH /api/campaigns/[id] { status: PENDING_APPROVAL }
4. Different PA/ADMIN approves (two-key rule enforced)
5. PA sends: POST /api/campaigns/[id]/send
6. Messages rendered per citizen ({{Citizen_Name}} substituted)
7. Sent in batches of 10 via WhatsApp provider
8. CampaignDelivery records track per-message status

---

## PART 4 — BUSINESS LOGIC RULES

### 4.1 Reference Number Generation (Race-Condition Safe)
All sequence numbers use findFirst + increment inside $transaction:
- Grievance:    GRV-YYYY-NNNN
- Petition:     REQ-{TYPE}-YYYY-NNNN
- Public Work:  WRK-{CAT}-YYYY-NNNN
- Letter:       LTR-IN/OUT-YYYY-NNNN
- Fund:         FUND-{SCHEME}-YYYY-NNNN
- Visitor:      VIS-YYYYMMDD-NNNN
- Assembly Q:   LAQ/LCQ/AQ-YYYY-NNNN

### 4.2 SLA and Overdue Rules
- Petitions: daysAllowed (default 7). If dueDate < now and status not terminal → isOverdue=true
- Tasks: dueDate field. Same overdue logic.
- Letters: dueDate field. Overdue count only (no flag update — live count).
- Funds: if stage unchanged for 30+ days → isStuck=true, stuckSince set
- Cron runs daily at 00:05 IST via Vercel or Windows Task Scheduler

### 4.3 Private Data Rules (Strictly Enforced)
- privateNotes: MINISTER, PA, ADMIN only
- endorsementText on Letter: MINISTER, PA, ADMIN only (BACK_OFFICER gets 403 on write)
- draftAnswerText on AssemblyQuestion: MINISTER, PA, ADMIN only
- applicantAadhar on PetitionRequest: MINISTER, PA, ADMIN only
- voterId / aadharLast4 on PartyWorker/Citizen: MINISTER, PA, ADMIN only
- Citizen phone for FIELD_OFFICER: masked as 91XXXXXX10
- stripPrivateFields() called before every response to lower roles

### 4.4 Two-Key Approval (Campaign)
Campaign approver must be a different user from the creator.
Enforced in POST /api/campaigns/[id]/approve:
if (campaign.createdById === user.id) → 403

### 4.5 Timeline Entries (Non-Negotiable)
Every status change on PetitionRequest, PublicWork, Letter, FundAllocation,
AssemblyQuestion MUST create a timeline entry with:
- performedByName (from session)
- performedByRole (from session)
- fromStatus, toStatus
- actionTaken description

### 4.6 Audit Log (Immutable)
Every sensitive write calls createAuditLog(). No DELETE handler exists on /api/audit-logs.
Captures: action, entityType, entityId, userId, oldValues, newValues, ipAddress, userAgent.

### 4.7 WhatsApp Intake AI Logic
Gemini extracts: language, category, priority, applicantName, villageName, issue, replyMessage.
Priority = URGENT if message mentions: death, accident, emergency, fire, flood, surgery.
Falls back to keyword detection if Gemini unavailable.
Reply is always in the citizen's own script.

### 4.8 Booth Grading Formula
Score = weighted average of survey responses per booth.
Grade: A (>80) = Stronghold, B (60-80) = Leaning, C (40-60) = Swing, D (<40) = Critical.
D-grade booths appear in Minister's morning briefing as red flags.

---

## PART 5 — DATABASE: ALL TABLES AND DATA FLOW

### 5.1 Complete Table Inventory (45 tables in PostgreSQL)

| # | Table | Purpose | Key Fields | Row Count |
|---|-------|---------|-----------|-----------|
| 1 | User | All system users | id, email, passwordHash, role | 30 |
| 2 | Grievance | Core public grievances | referenceNumber, status, intakeMethod | 475 |
| 3 | GrievanceStatusUpdate | Grievance history | grievanceId, oldStatus, newStatus | varies |
| 4 | Attachment | Files on grievances | url, mimeType, grievanceId | varies |
| 5 | Category | Grievance categories | name, color | seeded |
| 6 | PetitionRequest | Minister's office petitions | trackingNumber, type, status | 11 |
| 7 | RequestTimeline | Petition action history | petitionRequestId, actionTaken | varies |
| 8 | FileAttachment | Files on petitions/works | fileUrl, fileType, petitionRequestId | 0 |
| 9 | PublicWork | Constituency works | workCode, stage, category | 3 |
| 10 | WorkTimeline | Work progress history | publicWorkId, stage, percentageDone | varies |
| 11 | Mandal | Geographic unit | name, district | 6 |
| 12 | Village | Sub-mandal unit | name, mandalId | 4 |
| 13 | LocalLeader | Sarpanch/MPTC/Ward members | name, designation, mandalId | seeded |
| 14 | TourAppointment | Minister's calendar | title, eventType, startDate | 1 |
| 15 | VisitorLog | Office visitor register | tokenNumber, visitType, status | 0 |
| 16 | Letter | Official correspondence | letterNumber, direction, status | 0 |
| 17 | LetterTimeline | Letter action history | letterId, fromStatus, toStatus | 0 |
| 18 | PartyPost | Party position definitions | title, level, wing | 0 |
| 19 | PartyWorker | Party worker registry | name, phone, level, mandalId | 0 |
| 20 | Office | Physical offices | name, officeType, isDefault | 0 |
| 21 | Task | Cross-office tasks | title, status, assignedToId | 0 |
| 22 | Survey | Constituency surveys | title, status, targetLevel | 0 |
| 23 | SurveyQuestion | Survey questions | questionText, questionType, weight | 0 |
| 24 | SurveyResponse | Field responses | answers (JSON), boothNumber, GPS | 0 |
| 25 | BoothGrade | Computed booth scores | grade, totalScore, boothNumber | 0 |
| 26 | PollingBooth | ECI booth data | boothNumber, totalVoters | 0 |
| 27 | Household | Household registry | houseNumber, schemeBenefits | 0 |
| 28 | Citizen | Voter/citizen database | epicNumber, name, whatsappOptIn | 0 |
| 29 | FundAllocation | MLACDS/MPLADS tracking | referenceNumber, scheme, status | 0 |
| 30 | FundTimeline | Fund stage history | fundAllocationId, fromStatus | 0 |
| 31 | Campaign | Bulk WhatsApp/SMS | messageTemplate, segmentQuery | 0 |
| 32 | CampaignDelivery | Per-message delivery | phone, status, sentAt | 0 |
| 33 | AssemblyQuestion | LAQ/LCQ tracking | questionNumber, status, talkingPoints | 0 |
| 34 | AQTimeline | Question action history | assemblyQuestionId, fromStatus | 0 |
| 35 | WhatsAppMessage | Raw inbound messages | phone, message, isProcessed, mediaUrl | varies |
| 36 | AuditLog | Immutable audit trail | action, entityType, userId, oldValues | 0 |
| 37 | Notification | In-app notifications | userId, type, isRead | varies |
| 38 | CalendarEvent | General calendar | title, startDate, createdBy | varies |
| 39 | GovernmentProject | Legacy project model | referenceNumber, status | 0 |
| 40 | PatientGrievance | Legacy patient model | patientName, hospital | legacy |
| 41 | IndividualGrievance | Legacy individual model | name, subject | legacy |
| 42 | JobRequest | Legacy job model | name, subject | legacy |
| 43 | TTDRequest | TTD darshan requests | darshanDate, guests | legacy |
| 44 | ProjectStatusUpdate | Legacy project history | projectId, newStatus | legacy |
| 45 | _prisma_migrations | Migration tracking | migration_name, applied_steps_count | 5 |

### 5.2 Data Flow Diagram

```
CITIZEN
  │ WhatsApp / Online / Walk-in
  ▼
INTAKE LAYER
  ├── WhatsAppMessage (raw store)
  ├── Grievance (auto-created, ASSIGNED)
  └── VisitorLog (walk-in token)
  │
  ▼
PROCESSING LAYER
  ├── PetitionRequest (PA digitises paper slips)
  │     └── RequestTimeline (every action)
  ├── PublicWork (constituency works)
  │     └── WorkTimeline (stage progress)
  ├── Letter (official correspondence)
  │     └── LetterTimeline (dispatch/receipt)
  ├── FundAllocation (MLACDS/MPLADS)
  │     └── FundTimeline (bureaucratic stages)
  └── AssemblyQuestion (LAQ/LCQ)
        └── AQTimeline (answer lifecycle)
  │
  ▼
INTELLIGENCE LAYER
  ├── AuditLog (every write, immutable)
  ├── Notification (real-time alerts)
  ├── BoothGrade (survey → computed score)
  └── Campaign (bulk outbound messaging)
  │
  ▼
MINISTER DASHBOARD
  ├── Morning briefing (16 parallel queries)
  ├── Red flags (overdue, stuck, D-grade)
  ├── Analytics (trends, distributions)
  └── AI assistant (Gemini context-aware)
```

### 5.3 Key Relationships
- User → Grievance (assignedTo)
- User → PetitionRequest (handlingPa, assignedOfficial)
- Mandal → Village → LocalLeader → PetitionRequest (referral chain)
- PetitionRequest → RequestTimeline (full audit trail)
- PublicWork → WorkTimeline (progress log)
- Survey → SurveyQuestion → SurveyResponse → BoothGrade
- PollingBooth → Household → Citizen (constituency graph)
- Campaign → CampaignDelivery (per-citizen delivery tracking)
- WhatsAppMessage → Grievance (after processing)
- VisitorLog → PetitionRequest (convert-to-petition)

---

## PART 6 — API SURFACE (80+ ROUTES)

### 6.1 Public Routes (No Auth)
- POST /api/whatsapp/intake — WhatsApp webhook (Bearer WEBHOOK_SECRET)
- GET /api/track/[qrCode] — QR code tracking
- POST /api/auth/[...nextauth] — Login/logout

### 6.2 Grievance Routes
- GET/POST /api/grievances — List/create
- GET/PUT /api/grievances/[id] — Get/update
- GET /api/grievances/search — Full-text search
- POST /api/grievances/create — Public submission

### 6.3 PA Routes
- GET/POST /api/pa/petitions — List/create petitions
- GET/PATCH /api/pa/petitions/[id] — Get/update petition
- GET /api/pa/petitions/stats — 18 KPIs
- GET /api/pa/metadata — Mandals/villages/leaders for dropdowns

### 6.4 Minister Routes
- GET /api/minister/dashboard — Morning briefing stats
- GET /api/minister/analytics — Constituency analytics
- GET/POST /api/minister/projects — Public works
- GET/PATCH /api/minister/projects/[id] — Single work
- GET/POST /api/minister/events — Tour appointments
- GET /api/minister/map-data — Geo data

### 6.5 Visitor Routes
- GET/POST /api/visitors — List/register
- GET /api/visitors/stats — Today/week/month KPIs
- GET/PATCH /api/visitors/[id] — Get/update (CHECK_IN/CHECK_OUT)
- POST /api/visitors/[id]/convert-to-petition

### 6.6 Letter Routes
- GET/POST /api/letters — List/create
- GET/PATCH/DELETE /api/letters/[id] — Get/update/cancel
- GET /api/letters/stats — KPIs

### 6.7 Assembly Question Routes
- GET/POST /api/assembly-questions — List/create
- GET/PATCH /api/assembly-questions/[id] — Get/update
- GET /api/assembly-questions/stats — KPIs

### 6.8 AI Routes
- POST /api/ai/voice-intake — NLP extraction from speech
- POST /api/ai/duplicate-check — Check for duplicate petitions
- GET /api/ai/morning-briefing — Bilingual briefing text
- GET /api/ai/visit-brief — Mandal visit preparation
- POST /api/assistant/query — Gemini AI assistant
- GET /api/assistant/health — Gemini + DB health check

### 6.9 Other Key Routes
- GET/POST /api/party-workers — Party worker registry
- GET/POST /api/party-posts — Party post definitions
- GET/POST /api/surveys — Constituency surveys
- POST /api/surveys/[id]/responses — Submit response
- POST /api/surveys/[id]/grade — Compute booth grades
- GET/POST /api/funds — Fund allocations
- GET/POST /api/constituents — Citizen database
- POST /api/constituents/bulk-import — ECI voter roll import
- GET/POST /api/campaigns — Bulk campaigns
- POST /api/campaigns/[id]/approve — Two-key approval
- POST /api/campaigns/[id]/send — Send campaign
- GET/POST /api/tasks — Task management
- GET/POST /api/offices — Office management
- POST /api/upload — File upload (local/S3)
- POST /api/cron/overdue — Overdue escalation
- GET /api/audit-logs — Immutable audit trail
- GET /api/reports/nightly-briefing — Executive digest
- GET/PATCH /api/notifications — In-app notifications
- GET/POST /api/users — User management (ADMIN)

---

## PART 7 — AI CAPABILITIES (WHAT IS REAL vs WHAT IS STUBBED)

### 7.1 Gemini AI — What It Does (When Key Is Valid)

| Feature | Route | What Gemini Does |
|---------|-------|-----------------|
| WhatsApp parsing | POST /api/whatsapp/intake | Extracts language, category, priority, names, village, generates reply in citizen's script |
| Assembly Question talking points | POST /api/assembly-questions | Auto-generates 5-6 bullet points for Minister to use in Assembly |
| Talking points regeneration | PATCH /api/assembly-questions/[id] | Re-generates with draft answer context |
| Morning briefing | GET /api/ai/morning-briefing | Bilingual executive digest (English + Telugu) |
| Visit brief | GET /api/ai/visit-brief | Mandal-specific speech points for Minister's tour |
| Voice intake NLP | POST /api/ai/voice-intake | Extracts name, phone, village, type, amount, hospital from speech transcript |
| Duplicate check | POST /api/ai/duplicate-check | Finds open petitions matching phone or name |
| AI assistant | POST /api/assistant/query | Context-aware answers using live DB stats |

### 7.2 Current AI Status
- GEMINI_API_KEY in .env starts with "AQ.Ab" — INVALID (must start "AIza")
- All AI calls fall to keyword fallback — system works but AI value is zero
- Fix: Get valid key from https://aistudio.google.com/app/apikey

### 7.3 Keyword Fallback (Always Active)
When Gemini is unavailable, buildFallbackParse() runs:
- Category detection by English keyword matching (water→CIVIL_WORK, medical→HEALTH, etc.)
- Priority detection: urgent/emergency/death/accident → URGENT
- Reply in English only (no script detection)

### 7.4 What AI Does NOT Do Yet
- OCR on uploaded documents (planned — needs Google Vision or Tesseract)
- Voice input from browser microphone (VoiceIntake.tsx component exists, not wired)
- Predictive analytics (which booths will swing, which petitions will escalate)
- Auto-routing petitions to departments without PA intervention
- Sentiment analysis on survey responses
- Duplicate grievance detection at intake (only petition duplicate check exists)

---

## PART 8 — WHATSAPP INTEGRATION (END TO END)

### 8.1 Inbound Flow (Citizen → System)
```
Citizen's phone
  → WhatsApp Business API (Gupshup/Twilio/Meta)
  → POST /api/whatsapp/intake (Bearer WHATSAPP_WEBHOOK_SECRET)
  → Store raw message (WhatsAppMessage table)
  → Gemini AI parse (language/category/priority/names)
  → Generate GRV-YYYY-NNNN reference
  → Pick least-loaded BACK_OFFICER
  → Create Grievance (status: ASSIGNED, intakeMethod: WHATSAPP)
  → If media: create Attachment record
  → Create Notification for assigned officer
  → Send reply to citizen in their own script
```

### 8.2 Outbound Flow (System → Citizen)
```
lib/whatsapp-sender.ts
  → WHATSAPP_PROVIDER env var selects provider:
    gupshup → Gupshup API (URLSearchParams POST)
    twilio  → Twilio API (Basic auth)
    meta    → Meta Cloud API v19.0 (Bearer token)
    stub    → console.log only (CURRENT STATE)
```

### 8.3 Campaign Flow (Bulk Outbound)
```
PA creates campaign with segmentQuery
  → System counts matching citizens (whatsappOptIn: true)
  → Two-key approval (approver ≠ creator)
  → POST /api/campaigns/[id]/send
  → Render message per citizen ({{Citizen_Name}} substitution)
  → Batch of 10 → sendWhatsApp() per citizen
  → CampaignDelivery record per message (PENDING/SENT/DELIVERED/READ/FAILED)
```

### 8.4 Current WhatsApp Status
- WHATSAPP_PROVIDER=stub → all sends go to console.log only
- No real provider credentials in .env
- Webhook endpoint exists and is correct — just needs real provider registration
- Fix: Register with Gupshup/Twilio/Meta, add credentials, change WHATSAPP_PROVIDER

### 8.5 Media Handling
- Citizen sends photo/document/audio with WhatsApp message
- mediaUrl, mediaType, mediaCaption stored on WhatsAppMessage
- Attachment record created linked to the Grievance
- Back Officer sees attachment in grievance detail view
- MIME types: image→image/jpeg, document→application/pdf, audio→audio/ogg

---

## PART 9 — FILE AND DOCUMENT MANAGEMENT

### 9.1 Upload Flow
```
POST /api/upload (multipart/form-data)
  → Auth: PA/ADMIN/BACK_OFFICER/FIELD_OFFICER
  → MIME whitelist: images, PDF, Word, Excel (9 types)
  → 10 MB size limit
  → UUID filename to prevent collisions
  → If AWS_S3_BUCKET set: upload to S3 (ap-south-1)
  → Else: save to /public/uploads/ (local dev only)
  → Returns { fileUrl }
```

### 9.2 Attachment Types
- Grievance → Attachment (grievanceId FK)
- PetitionRequest → FileAttachment (petitionRequestId FK)
- PublicWork → FileAttachment (publicWorkId FK)
- Letter → fileUrl field (single scanned copy)
- AssemblyQuestion → fileUrl field (scanned question paper)
- WhatsAppMessage → mediaUrl field (citizen-sent media)

### 9.3 Current File Storage Status
- AWS_S3_BUCKET not set in .env
- All uploads go to /public/uploads/ on local disk
- On any serverless/container deployment, this directory is EPHEMERAL
- Files will be lost on restart
- Fix: Set AWS_S3_BUCKET, AWS_REGION, AWS credentials in .env

### 9.4 Document Browser UI
- /pa/documents page exists
- GET /api/documents route exists
- Partial implementation (~40%) — can list and upload, limited filtering
- No bulk download, no version history, no OCR

### 9.5 QR Code Tracking
- Every Grievance and PetitionRequest gets a qrCode field
- Public tracking at /track/[qrCode] — no auth required
- Citizens can scan QR code to check status
- QR generation uses qrcode npm package
- Physical receipts can be printed with QR code via /print/receipt

---

## PART 10 — SECURITY ARCHITECTURE

### 10.1 Authentication Chain
```
User submits email + password
  → NextAuth Credentials Provider (lib/auth-options.ts)
  → prisma.user.findUnique({ where: { email } })
  → bcrypt.compare(password, passwordHash) — cost factor 12
  → JWT created with { id, role, name, email, phone }
  → httpOnly cookie, 8-hour session
  → Every request: middleware.ts reads JWT via getToken()
```

### 10.2 Authorization Chain
```
Every API route:
  1. getAuthUser() → reads NextAuth session
  2. if (!user) return 401
  3. if (wrong role) return 403
  4. sanitizeInput() on all string inputs
  5. Prisma parameterized query (no SQL injection possible)
  6. stripPrivateFields() for lower roles
  7. createAuditLog() for sensitive writes
```

### 10.3 Security Headers (Every Response)
- X-Frame-Options: DENY
- X-Content-Type-Options: nosniff
- Referrer-Policy: strict-origin-when-cross-origin
- Permissions-Policy: camera=(), microphone=(), geolocation=(self)

### 10.4 Rate Limiting
- In-memory Map on login endpoint (/api/auth/callback/credentials)
- 100 attempts per IP per 15-minute window
- Returns 429 with Retry-After header
- Note: In-memory — resets on server restart. For production, use Upstash Redis.

### 10.5 Input Sanitization
- sanitizeInput() in lib/input-sanitizer.ts
- Strips: <>, javascript:, on\w+= patterns
- Applied to all string inputs on every API route
- SQL injection prevented by Prisma parameterized queries

### 10.6 Known Security Gaps (Must Fix Before Production)
1. Rate limiter is in-memory — resets on restart, not shared across instances
2. No CSRF token on state-changing routes (relies on SameSite cookie only)
3. No HTTPS enforcement in next.config.js (needs HSTS header)
4. Default passwords not rotated (all 30 users still on seed passwords)
5. Gemini API key invalid — AI features degraded
6. WhatsApp provider is stub — no real sends

---

## PART 11 — FRONTEND: WHAT EACH ROLE SEES

### 11.1 Minister Dashboard (/minister/dashboard)
- Morning briefing card: overdue petitions, stuck works, today's visitors
- Red flags panel: items needing immediate attention
- Analytics charts: category distribution, monthly trends, mandal-wise
- Constituency map (Leaflet) with work locations
- Calendar: today's tour appointments
- AI assistant panel (Gemini-powered)
- Quick links: grievances, works, letters, assembly questions

### 11.2 PA Dashboard (/pa/dashboard)
- Petition command center: all petitions with SLA timers
- Overdue counter (red badge)
- Quick create: new petition, new visitor, new letter
- WhatsApp pending messages panel
- Campaign management
- Constituent directory
- Fund allocation tracker
- Assembly questions tracker
- Party workers registry
- Survey management

### 11.3 Back Officer Dashboard (/back-officer/dashboard)
- Grievance entry form
- Visitor registration
- Works entry
- Letters entry
- No private notes visible anywhere

### 11.4 Field Officer Dashboard (/field-officer/dashboard)
- Assigned petitions (geo-scoped to their mandals)
- Assigned tasks
- Works in their area
- Survey response submission
- Status update form

### 11.5 Admin Dashboard (/admin/dashboard)
- User management (create/edit users)
- Audit log viewer
- System stats
- Party posts management
- Office management

### 11.6 Visitor Dashboard (/visitors/dashboard)
- Today's visitor queue with token numbers
- Check-in / check-out actions
- VIP flag management
- Convert to petition button
- Stats: waiting, in-meeting, completed today

### 11.7 Letters Dashboard (/letters/dashboard)
- Inbound/outbound letter list
- Status pipeline view
- Peshi fields: file number, e-Office ref, endorsement text
- File movement tracking (currentlyWithName/Dept)
- Overdue response alerts

---

## PART 12 — AUTOMATION AND CRON JOBS

### 12.1 Overdue Escalation Cron
- Schedule: Daily at 00:05 IST (18:35 UTC)
- Vercel: vercel.json cron block
- Windows: setup-cron.bat registers Task Scheduler job
- Manual trigger: POST /api/cron/overdue with Bearer CRON_SECRET

What it does (all 4 run in parallel):
1. escalatePetitions: marks isOverdue=true, notifies all PA users
2. escalateTasks: marks isOverdue=true, notifies PA/ADMIN
3. countOverdueLetters: live count only (no flag update)
4. escalateFunds: marks isStuck=true after 30+ days in same stage

### 12.2 What Automation Is Missing
- Email notifications (not implemented — no email provider)
- SMS notifications (not implemented)
- Auto-escalation to higher officials after N days
- Scheduled reports (weekly/monthly PDF to Minister's email)
- Auto-close resolved grievances after 30 days
- Duplicate grievance detection at intake
- Auto-assignment based on category/mandal (currently least-loaded officer only)

---

## PART 13 — MOBILE APP STATUS

### 13.1 Flutter App (flutter_app/)
- Exists as a separate Flutter project
- Has screens, services, models, widgets
- NOT integrated with this backend
- Calls no API from this Next.js application
- Status: ~20% complete, not deployable

### 13.2 What Mobile App Needs to Work
- API base URL configuration pointing to production domain
- JWT token storage (flutter_secure_storage)
- Login screen calling POST /api/auth/callback/credentials
- Role-based navigation (Minister/PA/Field Officer views)
- QR code scanner (for tracking grievances)
- Camera integration (for uploading photos to /api/upload)
- Push notifications (Firebase FCM)
- Offline mode for field officers (sync when connected)

### 13.3 QR Code Scanning Requirement
- Citizens receive physical receipts with QR codes
- Mobile app needs camera permission + QR scanner library
- Scan → navigate to /track/[qrCode] (public, no auth)
- Field Officers need QR scanner to look up petitions in the field

### 13.4 OCR Requirement (Not Yet Built)
- Citizens bring handwritten petitions to the office
- Back Officer photographs the petition
- OCR extracts: name, phone, village, issue type
- Pre-fills the petition creation form
- Needs: Google Vision API or Tesseract.js
- Integration point: POST /api/upload → OCR → return extracted fields

---

## PART 14 — DEPLOYMENT STATUS AND GAPS

### 14.1 Current State
- Running: localhost:3000 only
- Database: PostgreSQL on localhost:5432/grievance_db
- Build: Clean (npm run build passes, zero TypeScript errors)
- Tests: 71/71 Playwright tests passing (20 auth + 51 grievances)
- WhatsApp: stub (console.log only)
- AI: invalid Gemini key (keyword fallback active)
- File storage: local disk /public/uploads/
- HTTPS: not configured

### 14.2 What Is Needed for Production Deployment

INFRASTRUCTURE:
- [ ] Hosted PostgreSQL (AWS RDS ap-south-1 recommended)
- [ ] Domain name (e.g. grievance.telangana.gov.in)
- [ ] SSL certificate (Let's Encrypt or AWS ACM)
- [ ] Server (AWS EC2 t3.medium or Vercel Pro)
- [ ] AWS S3 bucket for file uploads
- [ ] Redis instance for rate limiting (Upstash recommended)

CONFIGURATION:
- [ ] Valid Gemini API key (AIza... from aistudio.google.com)
- [ ] WhatsApp Business API account (Gupshup/Twilio/Meta)
- [ ] NEXTAUTH_URL=https://yourdomain.gov.in
- [ ] NODE_ENV=production
- [ ] Rotate all 30 user passwords from seed defaults
- [ ] Run: npx prisma migrate resolve --applied "20250813000000_enhance_visitor_log"
- [ ] Run: npx prisma migrate deploy on production DB

SECURITY:
- [ ] HSTS header in next.config.js
- [ ] Redis-backed rate limiter (replace in-memory)
- [ ] CSRF protection on state-changing routes
- [ ] Penetration test before go-live

DATA:
- [ ] Seed all empty tables with real operational data
- [ ] Import ECI voter rolls into Citizen/Household/PollingBooth tables
- [ ] Create real party posts and offices
- [ ] Register real local leaders

### 14.3 Migration Issue (MUST FIX FIRST)
One migration is recorded as FAILED in _prisma_migrations:
  20250813000000_enhance_visitor_log — FAILED
The VisitorLog table EXISTS correctly but Prisma marked it failed.
This blocks ALL future migrations.
Fix: npx prisma migrate resolve --applied "20250813000000_enhance_visitor_log"

---

## PART 15 — CAN THIS BE GIVEN TO THE MINISTER TODAY?

### Verdict: NOT YET — Staging-Ready in ~20 hours of work

### What Works Right Now (Evidence-Based)
- Real bcrypt authentication with 30 users
- Real PostgreSQL with 475 grievances
- Real role enforcement on every API route and middleware
- TypeScript compiles with zero errors
- Clean production build (npm run build passes)
- 71/71 Playwright tests passing
- Consistent government design system across all pages
- Input sanitization on all API inputs
- Security headers on all responses
- Audit log infrastructure (code correct)
- Self-service password change (bcrypt cost 12)
- All race conditions fixed ($transaction on all sequence numbers)
- Private data leaks fixed (stripPrivateFields on all responses)
- Middleware correctly returns 401 for unauthenticated API calls

### What Does NOT Work (Must Fix Before Handoff)
1. WhatsApp sends nothing real (WHATSAPP_PROVIDER=stub)
2. AI features degraded (invalid Gemini key)
3. Files lost on restart (no S3 configured)
4. No HTTPS (localhost only)
5. No production database (localhost only)
6. Default passwords not rotated
7. Failed migration blocks future schema changes
8. 14 of 20 key tables have zero rows (never used operationally)
9. Rate limiter resets on restart (in-memory, not Redis)

### Minimum Viable Handoff Checklist (20 hours)
1. Fix failed migration (30 min)
2. Get valid Gemini API key (15 min)
3. Register WhatsApp Business account + configure provider (2 hrs)
4. Provision hosted PostgreSQL + migrate + seed (3 hrs)
5. Register domain + SSL + set NEXTAUTH_URL (2 hrs)
6. Configure AWS S3 for file uploads (1 hr)
7. Rotate all 30 user passwords (1 hr)
8. Seed all empty tables with real data (3 hrs)
9. Switch rate limiter to Redis (2 hrs)
10. Add HSTS to next.config.js (30 min)
11. UAT with real ministerial staff (4 hrs)

---

## PART 16 — MODULE STATUS REGISTRY (CURRENT)

| Module | Frontend | API | DB Data | Tests | Production Ready |
|--------|----------|-----|---------|-------|-----------------|
| Authentication | ✅ | ✅ | ✅ 30 users | ✅ 20/20 | ✅ Yes |
| Grievances | ✅ | ✅ | ✅ 475 rows | ✅ 51/51 | ✅ Yes |
| PA Petitions | ✅ | ✅ | ✅ 11 rows | ⚠️ manual | ⚠️ Needs data |
| Visitor Management | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs data |
| Letters + Peshi | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs data |
| Assembly Questions | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs AI key |
| Minister Dashboard | ✅ | ✅ | ⚠️ minimal | ⚠️ manual | ⚠️ Needs data |
| Public Works | ✅ | ✅ | ⚠️ 3 rows | ⚠️ manual | ⚠️ Needs data |
| Fund Tracking | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs data |
| Party Workers | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs data |
| Party Posts | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs data |
| Offices | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs data |
| Tasks | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs data |
| Surveys + Booth Grading | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs data |
| Constituent Database | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Needs ECI import |
| Bulk Campaigns | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ❌ Needs WhatsApp |
| WhatsApp Intake | — | ✅ | ⚠️ varies | ✅ tested | ❌ Needs real provider |
| AI Assistant | ✅ | ✅ | — | ⚠️ manual | ❌ Needs valid key |
| File Upload | ✅ | ✅ | ❌ 0 files | ⚠️ manual | ❌ Needs S3 |
| Audit Logs | ✅ | ✅ | ❌ 0 rows | ⚠️ manual | ⚠️ Will fill on use |
| Overdue Cron | — | ✅ | — | ⚠️ manual | ⚠️ Needs deployment |
| Field Officer | ✅ | ✅ | ⚠️ minimal | ⚠️ manual | ⚠️ Needs data |
| Document Management | ⚠️ partial | ⚠️ partial | ❌ 0 rows | ❌ | ❌ Incomplete |
| Mobile App (Flutter) | ❌ | — | — | ❌ | ❌ Not integrated |
| Multi-language UI | ❌ | — | — | ❌ | ❌ Not built |
| Voice Input (browser) | ❌ | — | — | ❌ | ❌ Not built |

---

## PART 17 — GAPS, ISSUES, AND ERRORS (ALL ROLES)

### 17.1 Critical Gaps (Blocking Production)
1. WhatsApp provider not configured — core intake workflow non-functional
2. Gemini API key invalid — all AI features degraded to keyword fallback
3. No S3 — uploaded files lost on server restart
4. No HTTPS — NextAuth sessions won't work in production
5. No production database — localhost only
6. Failed migration — blocks all future schema changes
7. Default passwords not rotated — security risk

### 17.2 High Priority Gaps
8. Rate limiter is in-memory — not suitable for multi-instance deployment
9. No CSRF protection on state-changing routes
10. 14 key tables empty — system has never been used operationally
11. No email notifications — overdue alerts only go to in-app notifications
12. No SMS fallback for citizens without WhatsApp
13. Flutter mobile app not integrated with this backend
14. Document management only ~40% complete

### 17.3 Medium Priority Gaps
15. No OCR for handwritten petition digitisation
16. No voice input from browser microphone (component exists, not wired)
17. No multi-language UI (Telugu/Urdu/Hindi) — only English interface
18. No bulk export (PDF/Excel) for grievances, petitions, works
19. No scheduled reports (weekly digest to Minister's email)
20. No auto-close for resolved grievances
21. Bypass login page files still exist as dead code
22. 11 redundant seed files in prisma/ folder
23. Dead code: lib/db.js, lib/db.ts, lib/ollama.ts, lib/ollama.js

### 17.4 Low Priority / Technical Debt
24. legacy backend/ folder (NestJS) — not used
25. legacy web/ folder — not used
26. v0-new/ and v0-project/ folders — not used
27. Multiple test scripts in root (test-*.js files)
28. PatientGrievance, IndividualGrievance, JobRequest, TTDRequest models are legacy
29. GovernmentProject model is legacy (superseded by PublicWork)
30. CalendarEvent model partially overlaps with TourAppointment

### 17.5 Frontend-Specific Issues
31. All new module KPIs show zero (data issue, not code issue)
32. Assembly Questions AI talking points always show fallback text
33. Constituency map shows no works (0 PublicWork rows with coordinates)
34. Booth grading shows no data (0 Survey/BoothGrade rows)
35. Campaign send button works but sends nothing real

---

## PART 18 — WHAT NEEDS TO BE BUILT NEXT (PRIORITY ORDER)

### Phase 6A — Production Blockers (Do First)
1. Fix failed migration
2. Valid Gemini API key
3. WhatsApp Business account + provider config
4. Hosted PostgreSQL + domain + HTTPS
5. AWS S3 for file uploads
6. Password rotation for all 30 users
7. Seed all empty tables with real operational data

### Phase 6B — Missing Features (High Value)
8. OCR for handwritten petition digitisation
9. Email notifications (overdue alerts, status updates to citizens)
10. SMS fallback for citizens without WhatsApp
11. Bulk export (PDF/Excel) for all major modules
12. Scheduled weekly report to Minister's email
13. Redis-backed rate limiter

### Phase 7 — Multi-Language
14. Telugu UI translation (all labels, buttons, messages)
15. Urdu UI translation
16. Hindi UI translation
17. Language preference per user (stored in User.language)
18. Voice input from browser microphone (VoiceIntake.tsx needs wiring)

### Phase 8 — Mobile App
19. Wire Flutter app to this backend API
20. Login + JWT token storage
21. Role-based navigation (Minister/PA/Field Officer)
22. QR code scanner
23. Camera + photo upload
24. Push notifications (Firebase FCM)
25. Offline mode for field officers

### Phase 9 — Advanced AI
26. OCR pipeline (Google Vision API)
27. Predictive analytics (booth swing prediction)
28. Auto-routing petitions to departments
29. Sentiment analysis on survey responses
30. Duplicate grievance detection at intake

---

## PART 19 — ARCHITECT VIEW: WHAT IS SOLID, WHAT IS FRAGILE

### Solid (Do Not Change)
- Prisma schema as single source of truth
- $transaction pattern for all sequence number generation
- getAuthUser() + role check pattern on every API route
- stripPrivateFields() for private data protection
- createAuditLog() for every sensitive write
- sanitizeInput() on all string inputs
- middleware.ts ROLE_ROUTES + PUBLIC_PATHS pattern
- NextAuth JWT with bcrypt cost 12
- shadcn/ui + Tailwind gov-* design system

### Fragile (Handle With Care)
- In-memory rate limiter (resets on restart)
- Local file storage (ephemeral on serverless)
- Gemini AI (single point of failure — keyword fallback exists)
- WhatsApp provider (stub in dev — needs real credentials)
- Failed migration state (must resolve before any schema change)
- Legacy models (PatientGrievance, IndividualGrievance, etc.) — still in schema

### Never Touch
- Existing API route paths (clients depend on them)
- Existing DB column names (migrations are destructive)
- The Role enum values (hardcoded in middleware ROLE_ROUTES)
- The AuditLog table (immutable by design)
- The _prisma_migrations table (managed by Prisma only)

---

*Document generated by full system scan — August 2025*
*All findings based on direct code inspection, database queries, and test results*
*71/71 Playwright tests passing at time of generation*
