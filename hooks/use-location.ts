'use client'

import { useEffect, useSyncExternalStore } from 'react'

/**
 * The phone's real position, shared by every screen (separate from the ride's own GPS).
 * It starts by itself only if the rider already allowed location for this site;
 * otherwise it waits for a tap on a locate button, so no screen asks for permission unprompted.
 */
export interface Here {
  lat: number
  lon: number
  accuracyM: number
  t: number
}

export type LocationStatus = 'idle' | 'asking' | 'ok' | 'denied' | 'unavailable'

interface State {
  here: Here | null
  status: LocationStatus
}

let state: State = { here: null, status: 'idle' }
let watchId: number | null = null
let users = 0
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function start() {
  if (watchId !== null || typeof navigator === 'undefined') return
  if (!('geolocation' in navigator)) {
    set({ status: 'unavailable' })
    return
  }
  if (!state.here) set({ status: 'asking' })
  watchId = navigator.geolocation.watchPosition(
    (p) => set({ status: 'ok', here: { lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy || 99, t: p.timestamp } }),
    (err) => {
      set({ status: err.code === err.PERMISSION_DENIED ? 'denied' : state.here ? 'ok' : 'unavailable' })
      if (err.code === err.PERMISSION_DENIED) stop()
    },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
  )
}

function stop() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId)
  watchId = null
}

export const location = {
  /** Ask for the position now (call from a tap: the browser may show its permission prompt). */
  request: start,
}

/** Use on screens that show "you are here". Watching stops when no such screen is open. */
export function useLocation(): State {
  useEffect(() => {
    users++
    let cancelled = false
    const perms = (navigator as Navigator & { permissions?: Permissions }).permissions
    perms
      ?.query({ name: 'geolocation' as PermissionName })
      .then((p) => {
        if (!cancelled && p.state === 'granted') start()
        if (!cancelled && p.state === 'denied') set({ status: 'denied' })
      })
      .catch(() => {})
    return () => {
      cancelled = true
      users--
      if (users === 0) stop()
    }
  }, [])
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => state,
    () => state,
  )
}
