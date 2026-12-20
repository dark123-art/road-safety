import { RISK_BANDS } from './config'
import type { AuditStep, Hazard } from './types'

export type RiskBand = 'safe' | 'caution' | 'danger'

export function riskBand(pct: number): RiskBand {
  if (pct >= RISK_BANDS.dangerPct) return 'danger'
  if (pct >= RISK_BANDS.cautionPct) return 'caution'
  return 'safe'
}

/** CSS colour on the green → amber → red ramp, built from theme tokens so it follows light and dark. */
export function riskColor(pct: number): string {
  const p = Math.min(100, Math.max(0, pct))
  if (p < 50) return `color-mix(in oklab, var(--caution) ${Math.round(p * 2)}%, var(--safe))`
  return `color-mix(in oklab, var(--danger) ${Math.round((p - 50) * 2)}%, var(--caution))`
}

export interface RoadSegment {
  band: RiskBand
  points: [number, number][]
}

/** Join consecutive 10 m steps of the same risk band into one polyline, so the map draws a handful of lines. */
export function roadSegments(steps: AuditStep[]): RoadSegment[] {
  const out: RoadSegment[] = []
  for (const s of steps) {
    const band = riskBand(s.squeezePct)
    const last = out[out.length - 1]
    const pt: [number, number] = [s.lat, s.lon]
    if (last && last.band === band) last.points.push(pt)
    else {
      if (last) last.points.push(pt)
      out.push({ band, points: [pt] })
    }
  }
  return out
}

export interface StripBin {
  pct: number
  startM: number
}

/** Down-sample the audit into bins for the risk strip, keeping the worst step in each bin. */
export function stripBins(steps: AuditStep[], bins: number): StripBin[] {
  if (!steps.length) return []
  const size = Math.max(1, Math.ceil(steps.length / bins))
  const out: StripBin[] = []
  for (let i = 0; i < steps.length; i += size) {
    let pct = 0
    for (let j = i; j < Math.min(steps.length, i + size); j++) pct = Math.max(pct, steps[j].squeezePct)
    out.push({ pct, startM: steps[i].distM })
  }
  return out
}

export type HazardState = 'confirmed' | 'pending' | 'fixed'

export function hazardState(h: Hazard): HazardState {
  if (h.fixed) return 'fixed'
  return h.confirmed ? 'confirmed' : 'pending'
}
