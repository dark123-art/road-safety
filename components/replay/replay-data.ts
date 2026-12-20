// A real ride, replayed: public/replay/ride-2026-12-20.json (built from the 20 Dec 2026 test rides).
import type { WarnKind } from '@/lib/voice-text'

export interface ReplayData {
  about: string
  /** Wall-clock ms of replay time 0. */
  startClock: number
  durationMs: number
  phones: string[]
  /** [t ms, lat, lon, km/h], smoothed from all phones' GPS. */
  path: [number, number, number, number][]
  /** [t ms, phone index, lat, lon, type, km/h] */
  detections: [number, number, number, number, string, number][]
  /** [t ms, kind tapped, number of phones that felt it within 1.5 s] */
  taps: [number, WarnKind, number][]
  /** Jolts grouped across phones: [t ms, phones that felt it, matched a tap] */
  alerts: [number, number, boolean][]
  /** Hazards found on the earlier ride on the same road: [lat, lon, kind] */
  known: [number, number, WarnKind][]
}

export const PHONE_COLORS = ['#C94A0C', '#0A96B8', '#13875A']

/** Position and speed at replay time t, between path points. */
export function positionAt(d: ReplayData, t: number): { lat: number; lon: number; kmh: number } | null {
  const p = d.path
  if (!p.length) return null
  if (t <= p[0][0]) return { lat: p[0][1], lon: p[0][2], kmh: p[0][3] }
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i][0]) {
      const a = p[i - 1]
      const b = p[i]
      const f = (t - a[0]) / (b[0] - a[0])
      return { lat: a[1] + (b[1] - a[1]) * f, lon: a[2] + (b[2] - a[2]) * f, kmh: a[3] + (b[3] - a[3]) * f }
    }
  }
  const z = p[p.length - 1]
  return { lat: z[1], lon: z[2], kmh: z[3] }
}

export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dy = (a.lat - b.lat) * 111320
  const dx = (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(dx, dy)
}
