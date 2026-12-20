import { OVERTAKE } from './config'
import { catmullRom, resample } from './geo'
import type { RoadPoint } from './types'

export const SAMPLE_ROAD_NAME = 'Chennai loop: ECR to OMR (sample)'

const WAYPOINTS: RoadPoint[] = [
  { lat: 13.056, lon: 80.2585 },
  { lat: 13.0425, lon: 80.264 },
  { lat: 13.033, lon: 80.2655 },
  { lat: 13.02, lon: 80.2605 },
  { lat: 13.0065, lon: 80.257 },
  { lat: 12.994, lon: 80.259 },
  { lat: 12.983, lon: 80.26 },
  { lat: 12.969, lon: 80.259 },
  { lat: 12.955, lon: 80.2575 },
  { lat: 12.945, lon: 80.256 },
  { lat: 12.93, lon: 80.253 },
  { lat: 12.915, lon: 80.251 },
  { lat: 12.905, lon: 80.244 },
  { lat: 12.901, lon: 80.233 },
  { lat: 12.903, lon: 80.2275 },
  { lat: 12.918, lon: 80.2295 },
  { lat: 12.938, lon: 80.234 },
  { lat: 12.96, lon: 80.241 },
  { lat: 12.98, lon: 80.246 },
  { lat: 12.996, lon: 80.245 },
  { lat: 13.008, lon: 80.235 },
  { lat: 13.011, lon: 80.224 },
]

/** Blind bends, village junctions and bridge humps where sight drops. Positions are fractions of the route. */
const SIGHT_DIPS = [
  { at: 0.215, minM: 95, halfWidthM: 260 },
  { at: 0.395, minM: 135, halfWidthM: 220 },
  { at: 0.52, minM: 120, halfWidthM: 300 },
  { at: 0.7, minM: 175, halfWidthM: 200 },
  { at: 0.86, minM: 205, halfWidthM: 180 },
  { at: 0.3, minM: 270, halfWidthM: 160 },
  { at: 0.61, minM: 285, halfWidthM: 140 },
]

const smoothstep = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

function buildSampleRoad(): RoadPoint[] {
  const stepped = resample(catmullRom(WAYPOINTS, 24), OVERTAKE.stepM)
  const total = (stepped.length - 1) * OVERTAKE.stepM
  return stepped.map((p, i) => {
    const d = i * OVERTAKE.stepM
    let sight = Math.min(OVERTAKE.sightCapM, 470 + 90 * Math.sin(d / 900) + 40 * Math.sin(d / 260))
    for (const dip of SIGHT_DIPS) {
      const dist = Math.abs(d - dip.at * total)
      sight = Math.min(sight, dip.minM + (sight - dip.minM) * smoothstep(dist / dip.halfWidthM))
    }
    return { lat: p.lat, lon: p.lon, sightM: Math.round(sight) }
  })
}

export const SAMPLE_ROAD: RoadPoint[] = buildSampleRoad()

export function sampleRoadCsv(): string {
  return ['lat,lon,sight_m', ...SAMPLE_ROAD.map((p) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)},${p.sightM}`)].join('\n')
}
