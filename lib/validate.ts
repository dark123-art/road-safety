import { HAZARD_TYPES } from './hazard-meta'
import type { HazardReport, HazardType, PassReport } from './types'

const isNum = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,64}$/.test(v)

export function parseHazardReport(body: unknown): HazardReport | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (!isNum(b.lat, -90, 90) || !isNum(b.lon, -180, 180)) return null
  if (!HAZARD_TYPES.includes(b.type as HazardType)) return null
  if (!isNum(b.jolt, 0, 60) || !isNum(b.speedKmh, 0, 200) || !isId(b.riderId)) return null
  const at = typeof b.at === 'string' && !Number.isNaN(Date.parse(b.at)) ? b.at : new Date().toISOString()
  return {
    lat: b.lat,
    lon: b.lon,
    type: b.type as HazardType,
    jolt: b.jolt,
    speedKmh: b.speedKmh,
    riderId: b.riderId,
    at,
    night: b.night === true,
  }
}

export function parsePassReport(body: unknown): PassReport | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (!isId(b.hazardId) || !isId(b.riderId)) return null
  return {
    hazardId: b.hazardId,
    riderId: b.riderId,
    jolted: b.jolted === true,
    officerRepair: b.officerRepair === true,
    at: typeof b.at === 'string' && !Number.isNaN(Date.parse(b.at)) ? b.at : new Date().toISOString(),
  }
}
