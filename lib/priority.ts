import { PRIORITY } from './config'
import { HAZARD_META } from './hazard-meta'
import type { Hazard, HazardType, Rating, Stretch } from './types'

export type FixKind = HazardType | 'overtake'

export interface FixItem {
  id: string
  kind: FixKind
  rank: number
  rating: Rating
  score: number
  title: string
  place: string
  fix: string
  numbers: { label: string; value: string }[]
  lat: number
  lon: number
  hazard?: Hazard
  stretch?: Stretch
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

export function ratingFor(score: number): Rating {
  if (score >= PRIORITY.highScore) return 'high'
  if (score >= PRIORITY.mediumScore) return 'medium'
  return 'low'
}

/** Surface hazards are scored on their own scale: how hard they hit and how many riders felt them. */
export function hazardScore(h: Hazard, night: boolean): number {
  const severity = clamp01(h.jolt / PRIORITY.maxJoltMs2)
  const dayReports = h.riders - h.nightCount
  const reports = night ? dayReports + h.nightCount * PRIORITY.nightWeight : h.riders
  const traffic = clamp01(reports / PRIORITY.reportsForFullWeight)
  const base = 100 * (0.6 * severity + 0.4 * traffic)
  return Math.min(100, h.confirmed ? base : base * PRIORITY.pendingFactor)
}

/** Overtaking stretches are scored on their own scale: squeeze chance and how short the sight line gets. */
export function stretchScore(s: Stretch, night: boolean): number {
  const sightPenalty = clamp01(1 - s.minSightM / PRIORITY.stretchReferenceSightM)
  const base = 100 * (0.7 * (s.meanSqueezePct / 100) + 0.3 * sightPenalty)
  return Math.min(100, night ? base * PRIORITY.nightWeight : base)
}

export function buildFixList(hazards: Hazard[], stretches: Stretch[], night: boolean): FixItem[] {
  const hazardItems: FixItem[] = hazards
    .filter((h) => !h.fixed)
    .map((h) => {
      const score = hazardScore(h, night)
      return {
        id: h.id,
        kind: h.type,
        rank: 0,
        rating: ratingFor(score),
        score,
        title: HAZARD_META[h.type].label,
        place: h.place,
        fix: HAZARD_META[h.type].fix,
        numbers: [
          { label: 'Jolt', value: `${h.jolt.toFixed(1)} m/s²` },
          { label: 'Riders', value: `${h.riders}` },
          { label: 'Safe speed', value: `${h.safeSpeedKmh} km/h` },
        ],
        lat: h.lat,
        lon: h.lon,
        hazard: h,
      }
    })

  const stretchItems: FixItem[] = stretches.map((s) => {
    const score = stretchScore(s, night)
    return {
      id: s.id,
      kind: 'overtake',
      rank: 0,
      rating: ratingFor(score),
      score,
      title: `Overtaking squeeze ${s.id}`,
      place: s.place,
      fix: s.fix,
      numbers: [
        { label: 'Squeeze', value: `${Math.round(s.meanSqueezePct)}%` },
        { label: 'Length', value: `${Math.round(s.lengthM)} m` },
        { label: 'Min sight', value: `${Math.round(s.minSightM)} m` },
      ],
      lat: (s.startLat + s.endLat) / 2,
      lon: (s.startLon + s.endLon) / 2,
      stretch: s,
    }
  })

  return [...hazardItems, ...stretchItems]
    .sort((a, b) => b.score - a.score)
    .map((item, i) => ({ ...item, rank: i + 1 }))
}
