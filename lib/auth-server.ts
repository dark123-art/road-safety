/**
 * Sign-in with a 6-digit email code, using Supabase Auth (same project as the detections table).
 * The browser only talks to this server; the Supabase key never leaves it.
 * Without SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. on your own computer) sign-in is off and
 * every rider counts, as before.
 */
export interface AuthUser {
  id: string
  email: string | null
}

const url = () => (process.env.SUPABASE_URL ?? '').replace(/\/$/, '')
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

/** Sign-in shows only with SIGN_IN=1 (after the Supabase email template is set up) and Supabase configured. */
export const authEnabled = () => Boolean(url() && key()) && process.env.SIGN_IN === '1'

/**
 * With REQUIRE_SIGN_IN=1, only signed-in riders' reports confirm hazards (one person, one rider).
 * Off by default: anyone's rides count, and signing in links a rider's phones into one rider.
 */
export const signInRequired = () => authEnabled() && process.env.REQUIRE_SIGN_IN === '1'

const cache = new Map<string, { user: AuthUser | null; until: number }>()

/** The signed-in rider making this request, or null. Checked with Supabase, cached for 2 minutes. */
export async function userFrom(request: Request): Promise<AuthUser | null> {
  if (!authEnabled()) return null
  const h = request.headers.get('authorization') ?? ''
  if (!h.startsWith('Bearer ')) return null
  const token = h.slice(7).trim()
  if (!token || token.length > 4000) return null
  const hit = cache.get(token)
  if (hit && hit.until > Date.now()) return hit.user
  let user: AuthUser | null = null
  try {
    const res = await fetch(`${url()}/auth/v1/user`, { headers: { apikey: key(), Authorization: `Bearer ${token}` }, cache: 'no-store' })
    if (res.ok) {
      const u = (await res.json()) as { id?: string; email?: string }
      if (u.id) user = { id: u.id, email: u.email ?? null }
    }
  } catch {
    // Supabase unreachable: treat as not signed in for this request.
  }
  cache.set(token, { user, until: Date.now() + 120_000 })
  if (cache.size > 5000) cache.clear()
  return user
}

/** Call a Supabase Auth endpoint with the server key. */
export async function supabaseAuth(path: string, body: unknown, method = 'POST') {
  const res = await fetch(`${url()}/auth/v1/${path}`, {
    method,
    headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  })
  const text = await res.text()
  let json: Record<string, unknown> = {}
  try {
    json = text ? JSON.parse(text) : {}
  } catch {}
  return { ok: res.ok, status: res.status, json }
}

/** Rider id used for crowd confirmation: one per signed-in person, whatever phone or browser they use. */
export const accountRiderId = (u: AuthUser) => `u-${u.id}`
