const fs = require('fs')
const path = require('path')

const targets = ['lib/db', 'lib/schema', 'lib/reports', 'lib/ollama']
const results = {}
targets.forEach(t => results[t] = [])

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (['node_modules','.next','backend','web','v0-new','v0-project'].includes(e.name)) continue
      walk(full)
      continue
    }
    if (!['.ts','.tsx','.js'].includes(path.extname(e.name))) continue
    const content = fs.readFileSync(full, 'utf8')
    for (const t of targets) {
      if (content.includes(t)) results[t].push(full.replace('d:\\Grievance\\',''))
    }
  }
}

walk('d:\\Grievance\\app')
walk('d:\\Grievance\\lib')

for (const [k,v] of Object.entries(results)) {
  console.log(`\n${k}: ${v.length} files`)
  v.forEach(f => console.log('  ', f))
}
