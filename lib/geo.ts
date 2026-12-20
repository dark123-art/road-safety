import type { RoadPoint } from './types'

const EARTH_RADIUS_M = 6371000
const toRad = (deg: number) => (deg * Math.PI) / 180

export function haversineM(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const dLat = toRad(bLat - aLat)
  const dLon = toRad(bLon - aLon)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

export interface XY {
  x: number
  y: number
}

/** Flat projection in metres around the first point. Accurate for road-length tracks. */
export function toLocalXY(points: { lat: number; lon: number }[]): XY[] {
  if (points.length === 0) return []
  const lat0 = toRad(points[0].lat)
  const kx = EARTH_RADIUS_M * Math.cos(lat0) * (Math.PI / 180)
  const ky = EARTH_RADIUS_M * (Math.PI / 180)
  return points.map((p) => ({ x: (p.lon - points[0].lon) * kx, y: (p.lat - points[0].lat) * ky }))
}

export function cumulativeDistances(points: { lat: number; lon: number }[]): number[] {
  const out = [0]
  for (let i = 1; i < points.length; i++) {
    out.push(out[i - 1] + haversineM(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon))
  }
  return out
}

/** Re-sample a track into equal steps, interpolating any sight distance values. */
export function resample(points: RoadPoint[], stepM: number): RoadPoint[] {
  if (points.length < 2) return points.slice()
  const cum = cumulativeDistances(points)
  const total = cum[cum.length - 1]
  const out: RoadPoint[] = []
  let seg = 0
  for (let d = 0; d <= total; d += stepM) {
    while (seg < cum.length - 2 && cum[seg + 1] < d) seg++
    const span = cum[seg + 1] - cum[seg] || 1
    const t = Math.min(1, Math.max(0, (d - cum[seg]) / span))
    const a = points[seg]
    const b = points[seg + 1]
    const sight =
      a.sightM !== undefined && b.sightM !== undefined ? a.sightM + (b.sightM - a.sightM) * t : undefined
    out.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, sightM: sight })
  }
  return out
}

/** Smooth a coarse list of waypoints with a Catmull-Rom spline. */
export function catmullRom(points: RoadPoint[], subdivisions: number): RoadPoint[] {
  if (points.length < 3) return points.slice()
  const out: RoadPoint[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    for (let s = 0; s < subdivisions; s++) {
      const t = s / subdivisions
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push({ lat: f(p0.lat, p1.lat, p2.lat, p3.lat), lon: f(p0.lon, p1.lon, p2.lon, p3.lon) })
    }
  }
  out.push(points[points.length - 1])
  return out
}

export function formatDistance(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km`
  return `${Math.round(m)} m`
}
