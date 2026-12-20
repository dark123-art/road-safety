import { NextResponse } from 'next/server'
import { accountRiderId, authEnabled, userFrom, signInRequired } from '@/lib/auth-server'
import { applyPass } from '@/lib/hazard-store'
import { clientIp, limited } from '@/lib/rate-limit'
import { getStoreReady } from '@/lib/server-store'
import { parsePassReport } from '@/lib/validate'

/** Hazards as the public sees them: who reported them is never sent. */
function publicHazard<T extends { riderIds?: unknown }>(h: T): Omit<T, 'riderIds'> {
  const { riderIds, ...rest } = h
  void riderIds
  return rest
}

export const dynamic = 'force-dynamic'

/** Emails allowed to mark a hazard repaired straight away (comma-separated, e.g. a road office). */
const officers = () =>
  (process.env.OFFICER_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)

export async function GET() {
  return NextResponse.json({ passes: (await getStoreReady()).passes.slice(-200).map(({ riderId, ...p }) => (void riderId, p)) })
}

export async function POST(request: Request) {
  if (limited(`pass-ip:${clientIp(request)}`, 60, 60_000)) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  const body = await request.json().catch(() => null)
  const pass = parsePassReport(body)
  if (!pass) return NextResponse.json({ error: 'Invalid pass' }, { status: 400 })
  if (pass.riderId.startsWith('demo')) return NextResponse.json({ counted: false, reason: 'demo' }, { status: 202 })
  let officer = false
  if (authEnabled()) {
    const user = await userFrom(request)
    if (!user && signInRequired()) return NextResponse.json({ counted: false, reason: 'sign-in' }, { status: 202 })
    if (user) pass.riderId = accountRiderId(user)
    officer = Boolean(user?.email && officers().includes(user.email.toLowerCase()))
  }
  // Only a listed road officer can mark a hazard repaired in one step; everyone else counts as a pass.
  if (!officer) pass.officerRepair = false
  const store = await getStoreReady()
  const result = applyPass(store.hazards, pass)
  if (!result.hazard) return NextResponse.json({ error: 'Hazard not found' }, { status: 404 })
  store.hazards = result.hazards
  store.passes.push(pass)
  return NextResponse.json({ hazard: publicHazard(result.hazard), counted: true }, { status: 201 })
}
