// scripts/add-force-dynamic.js
// Prepends `export const dynamic = 'force-dynamic'` to every API route
// that doesn't already have it. Skips: auth/[...nextauth], categories (static), test-db, assistant/health.
const fs = require('fs')
const path = require('path')

const SKIP = new Set([
  'app/api/auth/[...nextauth]/route.ts',
  'app/api/categories/route.ts',       // already static in build
  'app/api/test-db/route.ts',
  'app/api/assistant/health/route.ts',
  'app/api/admin-data/route.ts',
  'app/api/field-data/route.ts',
  'app/api/minister-data/route.ts',
  'app/api/pa-data/route.ts',
])

const DIRECTIVE = "export const dynamic = 'force-dynamic'\n\n"

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) { walk(full); continue }
    if (e.name !== 'route.ts') continue
    const rel = full.replace(/\\/g, '/').replace('d:/Grievance/', '')
    if (SKIP.has(rel)) { console.log('SKIP', rel); continue }
    const content = fs.readFileSync(full, 'utf8')
    if (content.includes("force-dynamic")) { console.log('ALREADY', rel); continue }
    fs.writeFileSync(full, DIRECTIVE + content)
    console.log('PATCHED', rel)
  }
}

walk('d:/Grievance/app/api')
console.log('\nDone.')
