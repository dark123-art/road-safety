import { NextResponse } from 'next/server'
import { authEnabled, supabaseAuth } from '@/lib/auth-server'
import { clientIp, limited } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/

/** POST { email }: emails a 6-digit sign-in code. */
export async function POST(request: Request) {
  if (!authEnabled()) return NextResponse.json({ error: 'Sign-in is not set up on this server' }, { status: 501 })
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!EMAIL.test(email)) return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 })
  if (limited(`code-ip:${clientIp(request)}`, 5, 10 * 60_000) || limited(`code-mail:${email}`, 3, 10 * 60_000))
    return NextResponse.json({ error: 'Too many codes asked for. Wait 10 minutes and try again.' }, { status: 429 })
  const res = await supabaseAuth('otp', { email, create_user: true })
  if (!res.ok) {
    const msg = String(res.json.msg ?? res.json.error_description ?? res.json.message ?? 'Could not send the code')
    return NextResponse.json({ error: res.status === 429 ? 'Email limit reached. Try again in a few minutes.' : msg }, { status: res.status === 429 ? 429 : 502 })
  }
  return NextResponse.json({ sent: true })
}
