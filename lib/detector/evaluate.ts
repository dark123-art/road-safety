import { replayClip, replayRide, type ClipReplay, type DetectorEvent, type DetectorSettings, type Mount, type RawRide } from './engine'
import { unpackClip } from '../detections/clip'
import type { StoredDetection } from '../detections/types'

export interface ClipOutcome {
  d: StoredDetection
  before: ClipReplay
  after: ClipReplay
}

export interface ClipScore {
  outcomes: ClipOutcome[]
  real: { total: number; before: number; after: number }
  false: { total: number; before: number; after: number }
  unmarked: { total: number; before: number; after: number }
  typeChanged: number
}

/** Replay every stored clip with the saved settings (before) and the draft settings (after). */
export function scoreClips(dets: StoredDetection[], saved: DetectorSettings, draft: DetectorSettings): ClipScore {
  const s: ClipScore = {
    outcomes: [],
    real: { total: 0, before: 0, after: 0 },
    false: { total: 0, before: 0, after: 0 },
    unmarked: { total: 0, before: 0, after: 0 },
    typeChanged: 0,
  }
  for (const d of dets) {
    if (!d.clip || !d.clip.t.length) continue
    const clip = unpackClip(d.clip)
    const before = replayClip(clip, d.mount, d.sensitivity, d.speedKmh, saved)
    const after = replayClip(clip, d.mount, d.sensitivity, d.speedKmh, draft)
    const bucket = d.label === 'real' ? s.real : d.label === 'false' ? s.false : s.unmarked
    bucket.total++
    if (before.fired) bucket.before++
    if (after.fired) bucket.after++
    if (before.fired && after.fired && before.type !== after.type) s.typeChanged++
    s.outcomes.push({ d, before, after })
  }
  return s
}

/** Share of marked detections that are real, among those that fire. Null when nothing marked fires. */
export function precision(real: number, falseCount: number): number | null {
  return real + falseCount ? Math.round((100 * real) / (real + falseCount)) : null
}

export interface RideScore {
  before: DetectorEvent[]
  after: DetectorEvent[]
  /** Fired with the draft settings but not the saved ones (more than 2 s from any saved detection). */
  added: DetectorEvent[]
  lost: DetectorEvent[]
}

export function scoreRide(ride: RawRide, mount: Mount, sensitivity: 'low' | 'normal' | 'high', saved: DetectorSettings, draft: DetectorSettings): RideScore {
  const before = replayRide(ride, mount, sensitivity, saved)
  const after = replayRide(ride, mount, sensitivity, draft)
  const near = (a: DetectorEvent, list: DetectorEvent[]) => list.some((b) => Math.abs(a.t - b.t) < 2)
  return { before, after, added: after.filter((e) => !near(e, before)), lost: before.filter((e) => !near(e, after)) }
}
