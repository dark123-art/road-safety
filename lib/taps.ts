// Ground truth from a second phone: someone taps a button at each real hazard, and those
// taps are matched by time to what the detector felt. No imports, so tests run it directly.

export type TapKind = 'pothole' | 'speed_breaker' | 'rough_patch' | 'hazard'

export interface Tap {
  /** ms since 1970, the marker phone's clock. */
  at: number
  kind: TapKind
}

export interface TimedDetection {
  id: string
  at: number
  type: string
}

export interface MatchResult<D extends TimedDetection = TimedDetection> {
  /** Detection matched to a tap: it was real. */
  hits: { detection: D; tap: Tap; diffMs: number }[]
  /** Detections with no tap nearby: false alarms. */
  falseAlarms: D[]
  /** Taps with no detection nearby: hazards the detector missed. */
  missed: Tap[]
  /** Share of tapped hazards the detector caught, 0..1 (null with no taps). */
  caught: number | null
  /** Share of detections that were false alarms, 0..1 (null with no detections). */
  falseShare: number | null
}

const KINDS: TapKind[] = ['pothole', 'speed_breaker', 'rough_patch', 'hazard']

export function tapsToCsv(taps: Tap[]): string {
  const rows = taps.map((t) => `${new Date(t.at).toISOString()},${t.at},${t.kind}`)
  return ['time,ms,kind', ...rows].join('\n')
}

/** Reads the marker's CSV (or any CSV with a time column and an optional kind column). */
export function parseTapsCsv(text: string): Tap[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const taps: Tap[] = []
  for (const line of lines) {
    const cells = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    let at = NaN
    const ms = cells.find((c) => /^\d{12,14}$/.test(c))
    if (ms) at = Number(ms)
    else {
      const iso = cells.find((c) => /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(c))
      if (iso) at = Date.parse(iso)
    }
    if (!Number.isFinite(at)) continue // header or junk
    const kind = (cells.find((c) => KINDS.includes(c as TapKind)) as TapKind | undefined) ?? 'hazard'
    taps.push({ at, kind })
  }
  return taps.sort((a, b) => a.at - b.at)
}

/**
 * The marker phone's clock minus the detecting phone's clock, guessed from the data: the median gap
 * between each tap and its nearest detection (within 30 s). Both phones on network time usually give ~0.
 */
export function estimateOffsetMs(detections: TimedDetection[], taps: Tap[]): number {
  const gaps: number[] = []
  for (const t of taps) {
    let best: number | null = null
    for (const d of detections) {
      const g = t.at - d.at
      if (Math.abs(g) <= 30_000 && (best === null || Math.abs(g) < Math.abs(best))) best = g
    }
    if (best !== null) gaps.push(best)
  }
  if (!gaps.length) return 0
  gaps.sort((a, b) => a - b)
  return Math.round(gaps[Math.floor(gaps.length / 2)])
}

/**
 * Pairs taps and detections one-to-one, closest first, when they are within `toleranceMs` after
 * removing `offsetMs`. Each detection and each tap is used at most once.
 */
export function matchTaps<D extends TimedDetection>(detections: D[], taps: Tap[], toleranceMs: number, offsetMs = 0): MatchResult<D> {
  const pairs: { di: number; ti: number; diff: number }[] = []
  detections.forEach((d, di) =>
    taps.forEach((t, ti) => {
      const diff = t.at - offsetMs - d.at
      if (Math.abs(diff) <= toleranceMs) pairs.push({ di, ti, diff })
    }),
  )
  pairs.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))
  const usedD = new Set<number>()
  const usedT = new Set<number>()
  const hits: MatchResult<D>['hits'] = []
  for (const p of pairs) {
    if (usedD.has(p.di) || usedT.has(p.ti)) continue
    usedD.add(p.di)
    usedT.add(p.ti)
    hits.push({ detection: detections[p.di], tap: taps[p.ti], diffMs: p.diff })
  }
  hits.sort((a, b) => a.detection.at - b.detection.at)
  return {
    hits,
    falseAlarms: detections.filter((_, i) => !usedD.has(i)),
    missed: taps.filter((_, i) => !usedT.has(i)),
    caught: taps.length ? hits.length / taps.length : null,
    falseShare: detections.length ? (detections.length - hits.length) / detections.length : null,
  }
}

/** Detections that belong to the tapped stretch: from 1 minute before the first tap to 1 minute after the last. */
export function inTapWindow<T extends { at: number }>(detections: T[], taps: Tap[], offsetMs = 0, marginMs = 60_000): T[] {
  if (!taps.length) return []
  const from = taps[0].at - offsetMs - marginMs
  const to = taps[taps.length - 1].at - offsetMs + marginMs
  return detections.filter((d) => d.at >= from && d.at <= to)
}
