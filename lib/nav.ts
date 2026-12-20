'use client'

import { useSyncExternalStore } from 'react'
import { cumulative, type LatLon } from './route-geo'

export interface Place {
  name: string
  detail: string
  lat: number
  lon: number
}

export interface NavRoute {
  to: Place
  path: LatLon[]
  /** Cumulative metres along the path, per point. */
  cum: number[]
  distanceM: number
  durationS: number
}

interface NavState {
  route: NavRoute | null
  loading: boolean
  error: string | null
}

const KEY = 'rs_nav_v1'
const listeners = new Set<() => void>()
let state: NavState = { route: null, loading: false, error: null }
let loaded = false

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null') as Omit<NavRoute, 'cum'> | null
    if (r?.path?.length) state = { ...state, route: { ...r, cum: cumulative(r.path) } }
  } catch {}
}

function set(next: Partial<NavState>) {
  state = { ...state, ...next }
  if ('route' in next) {
    try {
      if (next.route) {
        const { cum, ...keep } = next.route
        void cum
        localStorage.setItem(KEY, JSON.stringify(keep))
      } else localStorage.removeItem(KEY)
    } catch {}
  }
  listeners.forEach((l) => l())
}

/** The phone's position once, for routing before a ride has GPS. */
export function currentPosition(): Promise<LatLon> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This phone cannot share its location'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([p.coords.latitude, p.coords.longitude]),
      (e) => reject(new Error(e.code === 1 ? 'Allow location so RoadSense can plan the route' : 'Could not find your location. Try again outside.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    )
  })
}

export const nav = {
  get: () => {
    load()
    return state
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },

  async search(q: string, near: LatLon | null, quick = false): Promise<Place[]> {
    const p = new URLSearchParams({ q })
    if (quick) p.set('quick', '1')
    if (near) p.set('near', `${near[0].toFixed(4)},${near[1].toFixed(4)}`)
    const res = await fetch(`/api/geocode?${p}`)
    const body = (await res.json().catch(() => ({}))) as { places?: Place[]; error?: string }
    if (!res.ok) throw new Error(body.error || 'Search failed')
    return body.places ?? []
  },

  /** Up to 3 road routes from `from` to the place (not kept: choose one with setRoute). */
  async plan(to: Place, from: LatLon): Promise<NavRoute[]> {
    const p = new URLSearchParams({ from: `${from[0]},${from[1]}`, to: `${to.lat},${to.lon}` })
    const res = await fetch(`/api/route?${p}`)
    const body = (await res.json().catch(() => ({}))) as {
      path?: LatLon[]
      distanceM?: number
      durationS?: number
      routes?: { path: LatLon[]; distanceM: number; durationS: number }[]
      error?: string
    }
    if (!res.ok || !body.path?.length) throw new Error(body.error || 'No route found')
    const list = body.routes?.length ? body.routes : [{ path: body.path, distanceM: body.distanceM ?? 0, durationS: body.durationS ?? 0 }]
    return list.map((r) => ({ to, path: r.path, cum: cumulative(r.path), distanceM: r.distanceM, durationS: r.durationS }))
  },

  /** Keep this route for the ride, until cleared or arrived. */
  setRoute: (route: NavRoute) => set({ route, error: null, loading: false }),

  /** Plan and keep the first route (used for re-routing during a ride). */
  async go(to: Place, from: LatLon) {
    set({ loading: true, error: null })
    try {
      const [first] = await nav.plan(to, from)
      set({ loading: false, route: first })
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'No route found' })
    }
  },

  clear: () => set({ route: null, error: null }),
}

export function useNav(): NavState {
  return useSyncExternalStore(nav.subscribe, nav.get, () => ({ route: null, loading: false, error: null }))
}

export const fmtKm = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`)
export const fmtMin = (s: number) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`)
