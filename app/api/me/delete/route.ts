import { NextResponse } from 'next/server'
import { authEnabled, supabaseAuth, userFrom } from '@/lib/auth-server'
import { getDetectionDb } from '@/lib/detections/server-db'
import { clientIp, limited } from '@/lib/rate-limit'
import { resetStore } from '@/lib/server-store'

export const dynamic = 'force-dynamic'

/**
 * POST { riderId, deleteAccount? }: deletes every detection made on this phone and, when signed in,
 * by this account on any phone. With deleteAccount, the sign-in account itself is deleted too.
 * The rider id is private to the phone (public lists show a scrambled stand-in).
 */
export async function POST(request: Request) {
  if (limited(`delete-ip:${clientIp(request)}`, 5, 10 * 60_000)) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  const body = (await request.json().catch(() => null)) as { riderId?: unknown; deleteAccount?: unknown } | null
  const riderId = typeof body?.riderId === 'string' && /^[\w-]{4,64}$/.test(body.riderId) ? body.riderId : null
  if (!riderId) return NextResponse.json({ error: 'Missing rider id' }, { status: 400 })
  const user = authEnabled() ? await userFrom(request) : null
  try {
    const deleted = await getDetectionDb().deleteFor(riderId, user?.id ?? null)
    resetStore()
    let accountDeleted = false
    if (user && body?.deleteAccount === true) {
      const res = await supabaseAuth(`admin/users/${encodeURIComponent(user.id)}`, undefined, 'DELETE')
      accountDeleted = res.ok
    }
    return NextResponse.json({ deleted, accountDeleted })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not delete' }, { status: 503 })
  }
}
