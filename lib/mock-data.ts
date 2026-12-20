import { CROWD, OVERTAKE } from './config'
import { safeSpeedFor } from './hazard-meta'
import { seededRandom } from './overtake-model'
import { nearestPlace } from './places'
import { SAMPLE_ROAD } from './sample-road'
import type { Hazard, HazardType } from './types'

const TYPE_JOLT: Record<HazardType, [number, number]> = {
  pothole: [8.5, 13.5],
  speed_breaker: [5.5, 8],
  rough_patch: [4.5, 7],
  bump: [4.5, 6.5],
}

const TYPE_CYCLE: HazardType[] = [
  'pothole',
  'speed_breaker',
  'pothole',
  'rough_patch',
  'bump',
  'pothole',
  'speed_breaker',
  'rough_patch',
]

interface Seed {
  distM: number
  type: HazardType
  riders: number
  cleanPasses: number
}

/** A few hand-placed hazards near the start of the loop so the ride demo triggers a warning quickly. */
const HAND_PLACED: Seed[] = [
  { distM: 620, type: 'pothole', riders: 6, cleanPasses: 0 },
  { distM: 1450, type: 'speed_breaker', riders: 4, cleanPasses: 1 },
  { distM: 2300, type: 'rough_patch', riders: 2, cleanPasses: 0 },
]

function buildHazards(): Hazard[] {
  const rand = seededRandom(7311)
  const total = (SAMPLE_ROAD.length - 1) * OVERTAKE.stepM
  const generatedCount = 26
  const seeds: Seed[] = [...HAND_PLACED]
  for (let i = 0; i < generatedCount; i++) {
    const distM = 3000 + ((i + rand() * 0.6) / generatedCount) * (total - 3400)
    const riders = 1 + Math.floor(rand() * 7)
    const fixedRoll = rand()
    seeds.push({
      distM,
      type: TYPE_CYCLE[i % TYPE_CYCLE.length],
      riders,
      cleanPasses: riders >= CROWD.ridersNeeded && fixedRoll < 0.18 ? CROWD.cleanPassesToFix + Math.floor(rand() * 3) : Math.floor(rand() * 3),
    })
  }

  const start = new Date('2026-10-02T08:00:00+05:30').getTime()
  const span = new Date('2026-12-17T20:00:00+05:30').getTime() - start

  return seeds.map((s, i) => {
    const p = SAMPLE_ROAD[Math.min(SAMPLE_ROAD.length - 1, Math.round(s.distM / OVERTAKE.stepM))]
    const [lo, hi] = TYPE_JOLT[s.type]
    const jolt = Math.round((lo + rand() * (hi - lo)) * 10) / 10
    const confirmed = s.riders >= CROWD.ridersNeeded
    const offsetLat = (rand() - 0.5) * 0.00006
    const offsetLon = (rand() - 0.5) * 0.00006
    return {
      id: `h-${String(i + 1).padStart(3, '0')}`,
      type: s.type,
      lat: Math.round((p.lat + offsetLat) * 1e6) / 1e6,
      lon: Math.round((p.lon + offsetLon) * 1e6) / 1e6,
      jolt,
      speedKmh: Math.round(28 + rand() * 24),
      riders: s.riders,
      ridersNeeded: CROWD.ridersNeeded,
      confirmed,
      cleanPasses: s.cleanPasses,
      fixed: confirmed && s.cleanPasses >= CROWD.cleanPassesToFix,
      firstSeen: new Date(start + rand() * span).toISOString(),
      nightCount: Math.floor(rand() * (s.riders + 1)),
      safeSpeedKmh: safeSpeedFor(s.type, jolt),
      place: nearestPlace(p.lat, p.lon),
      riderIds: Array.from({ length: s.riders }, (_, k) => `seed-${i}-${k}`),
    }
  })
}

export const SEED_HAZARDS: Hazard[] = buildHazards()
