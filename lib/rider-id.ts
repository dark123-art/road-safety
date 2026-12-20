/** A random, anonymous id for this phone, kept between visits. Not linked to a name, number or login. */
const KEY = 'rs_rider_id'
let cached: string | null = null

export function getRiderId(): string {
  if (cached) return cached
  if (typeof window === 'undefined') return 'server'
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && /^[\w-]{4,64}$/.test(saved)) return (cached = saved)
  } catch {}
  const id = `r-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
  try {
    localStorage.setItem(KEY, id)
  } catch {}
  return (cached = id)
}

/** Start over with a new anonymous id (after Delete my data). */
export function resetRiderId() {
  cached = null
  try {
    localStorage.removeItem(KEY)
  } catch {}
}
