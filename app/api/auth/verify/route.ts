import { NextResponse } from 'next/server'
import { authEnabled, supabaseAuth } from '@/lib/auth-server'
import { clientIp, limited } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/** POST { email, code }: checks the code and returns a session. */
export async function POST(request: Request) {
  if (!authEnabled()) return NextResponse.json({ error: 'Sign-in is not set up on this server' }, { status: 501 })
  const body = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const code = typeof body?.code === 'string' ? body.code.replace(/\s/g, '') : ''
  if (!email || !/^\d{6,10}$/.test(code)) return NextResponse.json({ error: 'Enter the code from the email' }, { status: 400 })
  if (limited(`verify-ip:${clientIp(request)}`, 20, 10 * 60_000) || limited(`verify-mail:${email}`, 8, 10 * 60_000))
    return NextResponse.json({ error: 'Too many tries. Wait 10 minutes and ask for a new code.' }, { status: 429 })
  const res = await supabaseAuth('verify', { type: 'email', email, token: code })
  if (!res.ok) return NextResponse.json({ error: 'That code is wrong or has expired. Ask for a new one.' }, { status: 400 })
  const j = res.json as { access_token?: string; refresh_token?: string; expires_in?: number; user?: { id?: string; email?: string } }
  if (!j.access_token || !j.refresh_token || !j.user?.id) return NextResponse.json({ error: 'Sign-in failed' }, { status: 502 })
  return NextResponse.json({
    accessToken: j.access_token,
    refreshToken: j.refresh_token,
    expiresAt: Date.now() + (j.expires_in ?? 3600) * 1000,
    userId: j.user.id,
    email: j.user.email ?? email,
  })
}
