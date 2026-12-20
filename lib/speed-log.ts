'use client'

import { useSyncExternalStore } from 'react'
import type { SpeedEvent } from './speed-stats'

/** Every spoken warning and whether the rider slowed down, kept on this phone. */
const KEY = 'rs_speed_events'
const MAX = 1000
const listeners = new Set<() => void>()
let events: SpeedEvent[] | null = null
const EMPTY: SpeedEvent[] = []

function load(): SpeedEvent[] {
  if (events) return events
  if (typeof window === 'undefined') return EMPTY
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]')
    events = Array.isArray(raw) ? raw : []
  } catch {
    events = []
  }
  return events
}

export const speedLog = {
  add(e: SpeedEvent) {
    events = [...load(), e].slice(-MAX)
    try {
      localStorage.setItem(KEY, JSON.stringify(events))
    } catch {}
    listeners.forEach((l) => l())
  },
  clearAll() {
    events = []
    try {
      localStorage.removeItem(KEY)
    } catch {}
    listeners.forEach((l) => l())
  },
  clearDemo() {
    events = load().filter((e) => e.source !== 'demo')
    try {
      localStorage.setItem(KEY, JSON.stringify(events))
    } catch {}
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}

export function useSpeedEvents(): SpeedEvent[] {
  return useSyncExternalStore(speedLog.subscribe, load, () => EMPTY)
}
