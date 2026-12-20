// Geometry for navigation: progress along a route and hazards on it. No imports, so tests run it directly.

export type LatLon = [number, number]

const R = 6371000
const rad = (d: number) => (d * Math.PI) / 180

/** Metres between two points (equirectangular; accurate to well under 1% at route scale). */
export function metresBetween(a: LatLon, b: LatLon): number {
  const x = rad(b[1] - a[1]) * Math.cos(rad((a[0] + b[0]) / 2))
  const y = rad(b[0] - a[0])
  return Math.hypot(x, y) * R
}

/** Closest point on segment a-b to p: distance to it and the share (0..1) along the segment. */
function toSegment(p: LatLon, a: LatLon, b: LatLon): { d: number; f: number } {
  const k = Math.cos(rad(a[0]))
  const ax = a[1] * k, ay = a[0], bx = b[1] * k, by = b[0], px = p[1] * k, py = p[0]
  const dx = bx - ax, dy = by - ay
  const len2 = dx * dx + dy * dy
  const f = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
  const q: LatLon = [ay + f * dy, (ax + f * dx) / k]
  return { d: metresBetween(p, q), f }
}

/** Cumulative metres from the start to each point of the path. */
export function cumulative(path: LatLon[]): number[] {
  const out = [0]
  for (let i = 1; i < path.length; i++) out.push(out[i - 1] + metresBetween(path[i - 1], path[i]))
  return out
}

/** Where p is along the path: metres from the start, metres off the route, metres left to the end. */
export function progress(path: LatLon[], cum: number[], p: LatLon): { alongM: number; offM: number; leftM: number } {
  if (path.length < 2) return { alongM: 0, offM: path.length ? metresBetween(p, path[0]) : 0, leftM: 0 }
  let best = { d: Infinity, along: 0 }
  for (let i = 0; i < path.length - 1; i++) {
    const s = toSegment(p, path[i], path[i + 1])
    if (s.d < best.d) best = { d: s.d, along: cum[i] + s.f * (cum[i + 1] - cum[i]) }
  }
  const total = cum[cum.length - 1]
  return { alongM: best.along, offM: best.d, leftM: Math.max(0, total - best.along) }
}

/** Hazards within maxOffM of the route, with how far along the route each one is, in route order. */
export function onRoute<H extends { lat: number; lon: number }>(path: LatLon[], cum: number[], hazards: H[], maxOffM = 25): { hazard: H; alongM: number }[] {
  const out: { hazard: H; alongM: number }[] = []
  for (const h of hazards) {
    const pr = progress(path, cum, [h.lat, h.lon])
    if (pr.offM <= maxOffM) out.push({ hazard: h, alongM: pr.alongM })
  }
  return out.sort((a, b) => a.alongM - b.alongM)
}
