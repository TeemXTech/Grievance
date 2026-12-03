import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAuthUser } from '@/lib/auth-middleware'

const READ_ROLES = ['MINISTER', 'PA', 'ADMIN']

export async function GET() {
  // Auth check — health endpoint must not be publicly accessible
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!READ_ROLES.includes(user.role))
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  // Check Gemini
  let geminiStatus = 'unconfigured'
  if (process.env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`,
        { method: 'GET' }
      )
      geminiStatus = res.ok ? 'connected' : 'error'
    } catch {
      geminiStatus = 'unreachable'
    }
  }

  // Check DB
  let dbStatus = 'connected'
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch {
    dbStatus = 'disconnected'
  }

  return NextResponse.json({
    status: geminiStatus === 'connected' && dbStatus === 'connected' ? 'healthy' : 'degraded',
    services: { gemini: geminiStatus, database: dbStatus },
    timestamp: new Date().toISOString(),
  })
}
