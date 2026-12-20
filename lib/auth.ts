'use client'

import { useSyncExternalStore } from 'react'

/** The rider's sign-in on this phone (6-digit email code). Signed-in riders' reports confirm hazards. */
export interface Session {
  accessToken: string
  refreshToken: string
  expiresAt: number
  userId: string
  email: string | null
}

const KEY = 'rs_session_v1'
const listeners = new Set<() => void>()
let session: Session | null | undefined
let enabled: boolean | null = null
let refreshing: Promise<Session | null> | null = null

function load(): Session | null {
  if (session !== undefined) return session
  if (typeof window === 'undefined') return null
  try {
    session = JSON.parse(localStorage.getItem(KEY) || 'null')
  } catch {
    session = null
  }
  return session ?? null
}

function save(s: Session | null) {
  session = s
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch {}
  listeners.forEach((l) => l())
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(json.error || `Error ${res.status}`)
  return json
}

export const auth = {
  get: load,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
  /** Whether this server has sign-in set up (it is off on a local copy without Supabase). */
  async enabled(): Promise<boolean> {
    if (enabled !== null) return enabled
    try {
      const r = await fetch('/api/auth/status').then((x) => x.json())
      enabled = Boolean(r.enabled)
    } catch {
      return false
    }
    return enabled
  },
  sendCode: (email: string) => post<{ sent: boolean }>('/api/auth/send-code', { email }),
  async verify(email: string, code: string) {
    const s = await post<Session>('/api/auth/verify', { email, code })
    save(s)
    return s
  },
  signOut: () => save(null),
  /** Authorization header for API calls, refreshing the session first if it is about to expire. */
  async header(): Promise<Record<string, string>> {
    const s = load()
    if (!s) return {}
    if (s.expiresAt - Date.now() > 60_000) return { Authorization: `Bearer ${s.accessToken}` }
    refreshing ??= post<Session>('/api/auth/refresh', { refreshToken: s.refreshToken })
      .then((n) => {
        save(n)
        return n
      })
      .catch((err: Error) => {
        // Only a clear "signed out" ends the session; no signal just means try again later.
        if (/Signed out/.test(err.message)) save(null)
        return null
      })
      .finally(() => {
        refreshing = null
      })
    const n = await refreshing
    return n ? { Authorization: `Bearer ${n.accessToken}` } : {}
  },
}

export function useSession(): Session | null {
  return useSyncExternalStore(auth.subscribe, load, () => null)
}

// Open the account sheet from anywhere (top bar, ride screen).
const openListeners = new Set<() => void>()
let openNow = false
export const accountSheet = {
  open() {
    openNow = true
    openListeners.forEach((l) => l())
  },
  close() {
    openNow = false
    openListeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    openListeners.add(l)
    return () => {
      openListeners.delete(l)
    }
  },
  isOpen: () => openNow,
}
export function useAccountSheetOpen(): boolean {
  return useSyncExternalStore(accountSheet.subscribe, accountSheet.isOpen, () => false)
}
