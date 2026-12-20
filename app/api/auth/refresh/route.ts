import { NextResponse } from 'next/server'
import { authEnabled, supabaseAuth } from '@/lib/auth-server'
import { clientIp, limited } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/** POST { refreshToken }: a fresh session, so riders stay signed in. */
export async function POST(request: Request) {
  if (!authEnabled()) return NextResponse.json({ error: 'Sign-in is not set up on this server' }, { status: 501 })
  if (limited(`refresh-ip:${clientIp(request)}`, 60, 10 * 60_000)) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  const body = (await request.json().catch(() => null)) as { refreshToken?: unknown } | null
  const token = typeof body?.refreshToken === 'string' ? body.refreshToken : ''
  if (!token || token.length > 4000) return NextResponse.json({ error: 'Signed out' }, { status: 401 })
  const res = await supabaseAuth('token?grant_type=refresh_token', { refresh_token: token })
  const j = res.json as { access_token?: string; refresh_token?: string; expires_in?: number; user?: { id?: string; email?: string } }
  if (!res.ok || !j.access_token || !j.refresh_token || !j.user?.id) return NextResponse.json({ error: 'Signed out' }, { status: 401 })
  return NextResponse.json({
    accessToken: j.access_token,
    refreshToken: j.refresh_token,
    expiresAt: Date.now() + (j.expires_in ?? 3600) * 1000,
    userId: j.user.id,
    email: j.user.email ?? null,
  })
}
