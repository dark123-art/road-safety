import { OVERTAKE } from './config'
import type { OvertakeAssumptions, OvertakeInputs, OvertakeVerdict, VehicleType } from './types'

const KMH_TO_MS = 1 / 3.6
const MIN_CLOSING_MS = 0.3

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function seededRandom(seed: number) {
  return mulberry32(seed)
}

function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-9)
  const v = rand()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

const SAMPLE_Z: number[][] = (() => {
  const rand = mulberry32(OVERTAKE.seed)
  return Array.from({ length: OVERTAKE.samples }, () => [
    gaussian(rand),
    gaussian(rand),
    gaussian(rand),
    gaussian(rand),
  ])
})()

interface Geometry {
  needsM: number
  passTimeS: number
  riderTravelM: number
  oncomingTravelM: number
  feasible: boolean
}

export function passGeometry(
  riderKmh: number,
  aheadKmh: number,
  oncomingKmh: number,
  gapBeforeM: number,
  gapAfterM: number,
  vehicle: VehicleType,
  safetyBufferM: number,
): Geometry {
  const v1 = riderKmh * KMH_TO_MS
  const v2 = aheadKmh * KMH_TO_MS
  const v3 = oncomingKmh * KMH_TO_MS
  const closing = v1 - v2
  if (closing <= MIN_CLOSING_MS) {
    return { needsM: Infinity, passTimeS: Infinity, riderTravelM: Infinity, oncomingTravelM: Infinity, feasible: false }
  }
  const relativeM = gapBeforeM + OVERTAKE.vehicleLengthM[vehicle] + OVERTAKE.riderLengthM + gapAfterM
  const t = relativeM / closing
  const riderTravelM = v1 * t
  const oncomingTravelM = v3 * t
  return {
    needsM: riderTravelM + oncomingTravelM + safetyBufferM,
    passTimeS: t,
    riderTravelM,
    oncomingTravelM,
    feasible: true,
  }
}

/** Sorted distances needed across the speed/gap spread. Infeasible overtakes count as Infinity. */
export function needsDistribution(a: OvertakeAssumptions): Float64Array {
  const out = new Float64Array(SAMPLE_Z.length)
  SAMPLE_Z.forEach(([z0, z1, z2, z3], i) => {
    const rider = a.riderKmh * (1 + (z0 * a.speedSpreadPct) / 100)
    const ahead = a.aheadKmh * (1 + (z1 * a.speedSpreadPct) / 100)
    const oncoming = Math.max(0, a.oncomingKmh * (1 + (z2 * a.oncomingSpreadPct) / 100))
    const gapScale = Math.max(0.3, 1 + (z3 * a.gapSpreadPct) / 100)
    out[i] = passGeometry(
      rider,
      ahead,
      oncoming,
      a.gapBeforeM * gapScale,
      a.gapAfterM * gapScale,
      a.vehicle,
      a.safetyBufferM,
    ).needsM
  })
  return out.sort()
}

/** Share of modelled overtakes that need more road than the driver can see. */
export function squeezePct(sortedNeeds: Float64Array, sightM: number): number {
  let lo = 0
  let hi = sortedNeeds.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sortedNeeds[mid] <= sightM) lo = mid + 1
    else hi = mid
  }
  return ((sortedNeeds.length - lo) / sortedNeeds.length) * 100
}

export function evaluateOvertake(inputs: OvertakeInputs, base: OvertakeAssumptions): OvertakeVerdict {
  const assumptions: OvertakeAssumptions = { ...base, ...inputs }
  const nominal = passGeometry(
    inputs.riderKmh,
    inputs.aheadKmh,
    inputs.oncomingKmh,
    inputs.gapBeforeM,
    inputs.gapAfterM,
    inputs.vehicle,
    base.safetyBufferM,
  )
  const pct = squeezePct(needsDistribution(assumptions), inputs.sightM)
  return {
    squeezePct: pct,
    needsM: nominal.needsM,
    marginM: inputs.sightM - nominal.needsM,
    passTimeS: nominal.passTimeS,
    riderTravelM: nominal.riderTravelM,
    oncomingTravelM: nominal.oncomingTravelM,
    feasible: nominal.feasible,
  }
}

export const DEFAULT_ASSUMPTIONS: OvertakeAssumptions = { ...OVERTAKE.defaults }
