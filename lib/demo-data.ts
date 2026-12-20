'use client'

import { useSyncExternalStore } from 'react'
import { applyPass, applyReport } from './hazard-store'
import { SEED_HAZARDS } from './mock-data'
import type { Hazard, HazardReport, PassReport } from './types'

/**
 * Demo data lives only on this phone, only while "Demo ride" is chosen: the made-up Chennai hazards,
 * plus anything the demo ride or the demo tools add. It never reaches the server, so the public map
 * and fix list show real reports only.
 */
const listeners = new Set<() => void>()
let on = false
let hazards: Hazard[] = []
const EMPTY: Hazard[] = []
const emit = () => listeners.forEach((l) => l())

export const demoData = {
  isOn: () => on,
  setOn(value: boolean) {
    if (value === on) return
    on = value
    hazards = value ? structuredClone(SEED_HAZARDS) : []
    emit()
  },
  has: (hazardId: string) => on && hazards.some((h) => h.id === hazardId),
  report(r: HazardReport): Hazard {
    const res = applyReport(hazards, r)
    hazards = res.hazards
    emit()
    return res.hazard
  },
  pass(p: PassReport): Hazard | null {
    const res = applyPass(hazards, p)
    hazards = res.hazards
    emit()
    return res.hazard
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
  snapshot: () => (on ? hazards : EMPTY),
}

/** The demo hazards when demo mode is on, otherwise an empty list. */
export function useDemoHazards(): Hazard[] {
  return useSyncExternalStore(demoData.subscribe, demoData.snapshot, () => EMPTY)
}

export function useDemoOn(): boolean {
  return useSyncExternalStore(demoData.subscribe, demoData.isOn, () => false)
}
