import { HAZARD_TYPES } from '../hazard-meta'
import type { HazardType } from '../types'
import type { PackedClip, StoredDetection } from './types'

const MAX_CLIP = 3000
const num = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const id = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,80}$/.test(v)
const intArr = (v: unknown, n?: number): v is number[] =>
  Array.isArray(v) && v.length <= MAX_CLIP && (n === undefined || v.length === n) && v.every((x) => Number.isInteger(x) && Math.abs(x) < 1e7)

function parseClip(v: unknown): PackedClip | null | undefined {
  if (v === null || v === undefined) return null
  if (typeof v !== 'object') return undefined
  const c = v as Record<string, unknown>
  if (!intArr(c.t) || !intArr(c.mag, c.t.length) || !intArr(c.gyro, c.t.length)) return undefined
  return { t: c.t, mag: c.mag, gyro: c.gyro }
}

/** Check one detection sent by a phone. Returns null if anything is wrong. Demo detections are refused. */
export function parseStoredDetection(body: unknown): StoredDetection | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (!id(b.id) || !id(b.rideId) || !id(b.riderId)) return null
  if (!num(b.at, 1.5e12, Date.now() + 864e5)) return null
  if (!HAZARD_TYPES.includes(b.type as HazardType)) return null
  if (!num(b.jolt, 0, 200) || !num(b.score, 0, 1e4) || !num(b.thr, 0, 1e3) || !num(b.width, 0, 10) || !num(b.dir, -1, 1)) return null
  if (!num(b.speedKmh, 0, 300)) return null
  const hasPos = b.lat !== null && b.lon !== null
  if (hasPos && (!num(b.lat, -90, 90) || !num(b.lon, -180, 180))) return null
  if (b.gpsAccM !== null && !num(b.gpsAccM, 0, 1e5)) return null
  if (!['handlebar', 'pocket', 'bag'].includes(b.mount as string)) return null
  if (!['low', 'normal', 'high'].includes(b.sensitivity as string)) return null
  if (b.source !== 'phone' && b.source !== 'test') return null
  if (b.label !== null && b.label !== 'real' && b.label !== 'false') return null
  if (b.labelAt !== null && !num(b.labelAt, 0, Date.now() + 864e5)) return null
  if (!num(b.updatedAt, 0, Date.now() + 864e5)) return null
  const clip = parseClip(b.clip)
  if (clip === undefined) return null
  return {
    id: b.id,
    rideId: b.rideId,
    riderId: b.riderId,
    at: b.at,
    type: b.type as HazardType,
    jolt: b.jolt,
    score: b.score,
    thr: b.thr,
    width: b.width,
    dir: b.dir,
    speedKmh: b.speedKmh,
    lat: hasPos ? (b.lat as number) : null,
    lon: hasPos ? (b.lon as number) : null,
    gpsAccM: (b.gpsAccM as number | null) ?? null,
    mount: b.mount as StoredDetection['mount'],
    sensitivity: b.sensitivity as StoredDetection['sensitivity'],
    source: b.source,
    label: b.label as StoredDetection['label'],
    labelAt: (b.labelAt as number | null) ?? null,
    clip,
    updatedAt: b.updatedAt,
  }
}
