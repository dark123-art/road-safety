import { NextResponse } from 'next/server'
import { accountRiderId, authEnabled, userFrom, signInRequired } from '@/lib/auth-server'
import { applyReport } from '@/lib/hazard-store'
import { clientIp, limited } from '@/lib/rate-limit'
import { getStoreReady } from '@/lib/server-store'
import { parseHazardReport } from '@/lib/validate'

/** Hazards as the public sees them: who reported them is never sent. */
function publicHazard<T extends { riderIds?: unknown }>(h: T): Omit<T, 'riderIds'> {
  const { riderIds, ...rest } = h
  void riderIds
  return rest
}

export const dynamic = 'force-dynamic'

export async function GET() {
  // Which riders reported a hazard stays on the server.
  return NextResponse.json({ hazards: (await getStoreReady()).hazards.map(({ riderIds, ...h }) => (void riderIds, h)) })
}

/**
 * POST a hazard report. With REQUIRE_SIGN_IN=1, only signed-in riders' reports build the hazard map
 * (one person = one rider, whatever phone they use). Others get 202 { counted: false }: their detection
 * is still stored, it just does not confirm hazards.
 */
export async function POST(request: Request) {
  if (limited(`report-ip:${clientIp(request)}`, 60, 60_000)) return NextResponse.json({ error: 'Too many reports' }, { status: 429 })
  const body = await request.json().catch(() => null)
  const report = parseHazardReport(body)
  if (!report) return NextResponse.json({ error: 'Invalid report' }, { status: 400 })
  if (report.riderId.startsWith('demo')) return NextResponse.json({ counted: false, reason: 'demo' }, { status: 202 })
  if (authEnabled()) {
    const user = await userFrom(request)
    if (!user && signInRequired()) return NextResponse.json({ counted: false, reason: 'sign-in' }, { status: 202 })
    if (user) report.riderId = accountRiderId(user)
  }
  if (limited(`report-rider:${report.riderId}`, 30, 60_000)) return NextResponse.json({ error: 'Too many reports' }, { status: 429 })
  const store = await getStoreReady()
  const result = applyReport(store.hazards, report)
  store.hazards = result.hazards
  return NextResponse.json({ hazard: publicHazard(result.hazard), counted: true }, { status: 201 })
}
