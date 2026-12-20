'use client'

import { useSyncExternalStore } from 'react'
import { DEFAULT_SETTINGS, normaliseSettings, type DetectorSettings } from './engine'

const KEY = 'rs_detector_settings_v1'
const listeners = new Set<() => void>()
let current: DetectorSettings | null = null

function load(): DetectorSettings {
  if (current) return current
  if (typeof window === 'undefined') return DEFAULT_SETTINGS
  try {
    const raw = localStorage.getItem(KEY)
    current = raw ? normaliseSettings(JSON.parse(raw)) : DEFAULT_SETTINGS
  } catch {
    current = DEFAULT_SETTINGS
  }
  return current
}

/** The detector settings this phone uses. Changed on the Tune screen; read when a ride starts. */
export const detectorSettings = {
  get: load,
  set(next: DetectorSettings) {
    current = normaliseSettings(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(current))
    } catch {}
    listeners.forEach((l) => l())
  },
  reset() {
    current = DEFAULT_SETTINGS
    try {
      localStorage.removeItem(KEY)
    } catch {}
    listeners.forEach((l) => l())
  },
  isDefault: () => JSON.stringify(load()) === JSON.stringify(DEFAULT_SETTINGS),
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}

export function useDetectorSettings(): DetectorSettings {
  return useSyncExternalStore(detectorSettings.subscribe, load, () => DEFAULT_SETTINGS)
}
