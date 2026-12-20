/** One spoken warning and what the rider did afterwards. No imports, so tests can run it directly. */
export interface SpeedEvent {
  at: number
  hazardType: string
  safeKmh: number
  /** Speed when the first warning was given. */
  warnedAtKmh: number
  /** Lowest speed within 30 m of the hazard. */
  atHazardKmh: number
  /** The firm "you are too fast" warning was given. */
  urgent: boolean
  source: 'phone' | 'demo'
}

/** Riding up to this much over the safe speed still counts as slowing down enough. */
export const SPEED_TOLERANCE_KMH = 5

export interface SpeedStats {
  warnings: number
  /** Warnings given while the rider was too fast. */
  tooFast: number
  /** Of those, how many were at or near the safe speed at the hazard. */
  slowedInTime: number
  slowedPct: number | null
  avgWarnedKmh: number | null
  avgAtHazardKmh: number | null
}

export function speedStats(events: SpeedEvent[]): SpeedStats {
  const fast = events.filter((e) => e.urgent)
  const slowed = fast.filter((e) => e.atHazardKmh <= e.safeKmh + SPEED_TOLERANCE_KMH).length
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)
  return {
    warnings: events.length,
    tooFast: fast.length,
    slowedInTime: slowed,
    slowedPct: fast.length ? Math.round((100 * slowed) / fast.length) : null,
    avgWarnedKmh: avg(fast.map((e) => e.warnedAtKmh)),
    avgAtHazardKmh: avg(fast.map((e) => e.atHazardKmh)),
  }
}
