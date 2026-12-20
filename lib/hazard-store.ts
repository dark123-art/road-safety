import { CROWD } from './config'
import { haversineM } from './geo'
import { safeSpeedFor } from './hazard-meta'
import { nearestPlace } from './places'
import type { Hazard, HazardReport, PassReport } from './types'

const round1 = (n: number) => Math.round(n * 10) / 10

/** Merge a rider's report into the shared list. Several different riders within 15 m confirm a hazard. */
export function applyReport(hazards: Hazard[], r: HazardReport): { hazards: Hazard[]; hazard: Hazard } {
  let nearestIdx = -1
  let nearestD = Infinity
  hazards.forEach((h, i) => {
    const d = haversineM(h.lat, h.lon, r.lat, r.lon)
    if (d <= CROWD.clusterRadiusM && d < nearestD) {
      nearestD = d
      nearestIdx = i
    }
  })

  if (nearestIdx >= 0) {
    const h = hazards[nearestIdx]
    const riderIds = h.riderIds ?? []
    const isNewRider = !riderIds.includes(r.riderId)
    const riders = isNewRider ? h.riders + 1 : h.riders
    const weight = Math.max(1, h.riders)
    const jolt = round1((h.jolt * weight + r.jolt) / (weight + 1))
    const updated: Hazard = {
      ...h,
      type: r.type === 'pothole' ? 'pothole' : h.type,
      riders,
      riderIds: isNewRider ? [...riderIds, r.riderId] : riderIds,
      jolt,
      speedKmh: Math.round((h.speedKmh * weight + r.speedKmh) / (weight + 1)),
      confirmed: riders >= h.ridersNeeded,
      cleanPasses: 0,
      fixed: false,
      nightCount: h.nightCount + (r.night ? 1 : 0),
      safeSpeedKmh: safeSpeedFor(r.type === 'pothole' ? 'pothole' : h.type, jolt),
    }
    const next = hazards.slice()
    next[nearestIdx] = updated
    return { hazards: next, hazard: updated }
  }

  const created: Hazard = {
    id: `h-${Date.now().toString(36)}-${Math.round(Math.abs(r.lat * 1e6) % 1e4)}`,
    type: r.type,
    lat: r.lat,
    lon: r.lon,
    jolt: round1(r.jolt),
    speedKmh: Math.round(r.speedKmh),
    riders: 1,
    riderIds: [r.riderId],
    ridersNeeded: CROWD.ridersNeeded,
    confirmed: CROWD.ridersNeeded <= 1,
    cleanPasses: 0,
    fixed: false,
    firstSeen: r.at,
    nightCount: r.night ? 1 : 0,
    safeSpeedKmh: safeSpeedFor(r.type, r.jolt),
    place: nearestPlace(r.lat, r.lon),
  }
  return { hazards: [...hazards, created], hazard: created }
}

/** A pass without a jolt counts towards "likely fixed". A jolt resets the count. */
export function applyPass(hazards: Hazard[], p: PassReport): { hazards: Hazard[]; hazard: Hazard | null } {
  const idx = hazards.findIndex((h) => h.id === p.hazardId)
  if (idx < 0) return { hazards, hazard: null }
  const h = hazards[idx]
  let updated: Hazard
  if (p.officerRepair) {
    updated = { ...h, fixed: true, cleanPasses: Math.max(h.cleanPasses, CROWD.cleanPassesToFix) }
  } else if (p.jolted) {
    updated = { ...h, cleanPasses: 0, fixed: false }
  } else {
    const cleanPasses = h.cleanPasses + 1
    updated = { ...h, cleanPasses, fixed: h.confirmed && cleanPasses >= CROWD.cleanPassesToFix }
  }
  const next = hazards.slice()
  next[idx] = updated
  return { hazards: next, hazard: updated }
}
