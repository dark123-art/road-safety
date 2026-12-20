import { OVERTAKE } from './config'
import { cumulativeDistances, resample, toLocalXY } from './geo'
import { needsDistribution, squeezePct } from './overtake-model'
import { nearestPlace } from './places'
import type { AuditResult, AuditStep, OvertakeAssumptions, RoadPoint, Stretch } from './types'

export class TrackParseError extends Error {}

function parseCsv(text: string): RoadPoint[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.length === 0) return []
  const header = lines[0].toLowerCase().split(/[,;\t]/).map((h) => h.trim())
  const hasHeader = header.some((h) => /[a-z]/.test(h))
  const find = (names: string[]) => header.findIndex((h) => names.includes(h))
  const latIdx = hasHeader ? find(['lat', 'latitude', 'y']) : 0
  const lonIdx = hasHeader ? find(['lon', 'lng', 'long', 'longitude', 'x']) : 1
  const sightIdx = hasHeader ? find(['sight', 'sight_m', 'sightm', 'sight_distance', 'sight_distance_m']) : 2
  if (latIdx < 0 || lonIdx < 0) throw new TrackParseError('The CSV needs "lat" and "lon" columns.')
  const out: RoadPoint[] = []
  for (const line of lines.slice(hasHeader ? 1 : 0)) {
    const cells = line.split(/[,;\t]/)
    const lat = Number(cells[latIdx])
    const lon = Number(cells[lonIdx])
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const sight = sightIdx >= 0 ? Number(cells[sightIdx]) : NaN
    out.push({ lat, lon, sightM: Number.isFinite(sight) && sight > 0 ? sight : undefined })
  }
  return out
}

function parseXml(text: string, kind: 'gpx' | 'kml'): RoadPoint[] {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) throw new TrackParseError(`This ${kind.toUpperCase()} file could not be read.`)
  if (kind === 'gpx') {
    return Array.from(doc.querySelectorAll('trkpt, rtept'))
      .map((el) => ({ lat: Number(el.getAttribute('lat')), lon: Number(el.getAttribute('lon')) }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
  }
  const coords = Array.from(doc.getElementsByTagName('coordinates'))
    .map((el) => el.textContent ?? '')
    .join(' ')
  return coords
    .trim()
    .split(/\s+/)
    .map((triple) => {
      const [lon, lat] = triple.split(',').map(Number)
      return { lat, lon }
    })
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
}

function parseGeoJson(text: string): RoadPoint[] {
  const json = JSON.parse(text) as unknown
  const out: RoadPoint[] = []
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    const n = node as { type?: string; coordinates?: unknown; features?: unknown[]; geometry?: unknown }
    if (n.type === 'FeatureCollection' && Array.isArray(n.features)) n.features.forEach(visit)
    else if (n.type === 'Feature') visit(n.geometry)
    else if (n.type === 'LineString' && Array.isArray(n.coordinates)) {
      for (const c of n.coordinates as number[][]) out.push({ lon: c[0], lat: c[1] })
    } else if (n.type === 'MultiLineString' && Array.isArray(n.coordinates)) {
      for (const line of n.coordinates as number[][][]) for (const c of line) out.push({ lon: c[0], lat: c[1] })
    }
  }
  visit(json)
  return out.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
}

export function parseTrack(text: string, fileName = ''): RoadPoint[] {
  const trimmed = text.trim()
  if (!trimmed) throw new TrackParseError('The file is empty.')
  const lower = fileName.toLowerCase()
  let points: RoadPoint[]
  try {
    if (lower.endsWith('.gpx') || trimmed.includes('<gpx')) points = parseXml(trimmed, 'gpx')
    else if (lower.endsWith('.kml') || trimmed.includes('<kml')) points = parseXml(trimmed, 'kml')
    else if (lower.endsWith('.geojson') || lower.endsWith('.json') || trimmed.startsWith('{')) points = parseGeoJson(trimmed)
    else points = parseCsv(trimmed)
  } catch (err) {
    if (err instanceof TrackParseError) throw err
    throw new TrackParseError('We could not read this file. Check that it is CSV, GPX, KML or GeoJSON.')
  }
  if (points.length < 2) throw new TrackParseError('We need at least two GPS points to audit a road.')
  return points
}

/** Sight distance from road geometry: how far the chord can run before the bend hides it. */
export function estimateSight(points: RoadPoint[]): number[] {
  const xy = toLocalXY(points)
  const cum = cumulativeDistances(points)
  return xy.map((origin, i) => {
    let sight = OVERTAKE.sightCapM
    for (let j = i + 2; j < xy.length; j++) {
      if (cum[j] - cum[i] > OVERTAKE.sightCapM) break
      const dx = xy[j].x - origin.x
      const dy = xy[j].y - origin.y
      const len = Math.hypot(dx, dy) || 1
      let blocked = false
      for (let k = i + 1; k < j; k++) {
        const dev = Math.abs((xy[k].x - origin.x) * dy - (xy[k].y - origin.y) * dx) / len
        if (dev > OVERTAKE.lateralClearM) {
          blocked = true
          break
        }
      }
      if (blocked) {
        sight = cum[j - 1] - cum[i]
        break
      }
    }
    return sight
  })
}

function fixFor(minSightM: number): string {
  if (minSightM < 120) return 'Mark a no-overtaking zone: solid double centre line, signs both ways and rumble strips at entry.'
  if (minSightM < 200) return 'Cut back bushes on the inside of the bend, add a convex mirror and chevron boards.'
  return 'Paint a solid centre line and put up an "Overtaking risk ahead" sign 200 m before.'
}

function findStretches(steps: AuditStep[]): Stretch[] {
  const runs: { start: number; end: number }[] = []
  let start = -1
  steps.forEach((s, i) => {
    const flagged = s.squeezePct >= OVERTAKE.stretchThresholdPct
    if (flagged && start < 0) start = i
    if (!flagged && start >= 0) {
      runs.push({ start, end: i - 1 })
      start = -1
    }
  })
  if (start >= 0) runs.push({ start, end: steps.length - 1 })

  const merged: { start: number; end: number }[] = []
  for (const r of runs) {
    const last = merged[merged.length - 1]
    if (last && steps[r.start].distM - steps[last.end].distM <= OVERTAKE.mergeGapM) last.end = r.end
    else merged.push({ ...r })
  }

  return merged
    .map((r) => {
      const slice = steps.slice(r.start, r.end + 1)
      const lengthM = steps[r.end].distM - steps[r.start].distM + OVERTAKE.stepM
      const meanSqueezePct = slice.reduce((s, x) => s + x.squeezePct, 0) / slice.length
      const minSightM = Math.round(Math.min(...slice.map((x) => x.sightM)))
      const mid = steps[Math.floor((r.start + r.end) / 2)]
      return {
        lengthM,
        meanSqueezePct,
        minSightM,
        startLat: steps[r.start].lat,
        startLon: steps[r.start].lon,
        endLat: steps[r.end].lat,
        endLon: steps[r.end].lon,
        startM: steps[r.start].distM,
        endM: steps[r.end].distM,
        fix: fixFor(minSightM),
        place: nearestPlace(mid.lat, mid.lon),
        score: meanSqueezePct * Math.sqrt(lengthM),
      }
    })
    .filter((s) => s.lengthM >= OVERTAKE.minStretchM)
    .sort((a, b) => b.score - a.score)
    .map(({ score: _score, ...s }, i) => ({ ...s, id: `S${i + 1}` }))
}

export function runAudit(points: RoadPoint[], assumptions: OvertakeAssumptions, name: string): AuditResult {
  const stepped = resample(points, OVERTAKE.stepM)
  const hasSight = stepped.every((p) => p.sightM !== undefined)
  const sights = hasSight ? stepped.map((p) => p.sightM as number) : estimateSight(stepped)
  const needs = needsDistribution(assumptions)
  const steps: AuditStep[] = stepped.map((p, i) => ({
    index: i,
    distM: i * OVERTAKE.stepM,
    lat: p.lat,
    lon: p.lon,
    sightM: sights[i],
    squeezePct: squeezePct(needs, sights[i]),
  }))
  return {
    name,
    steps,
    stretches: findStretches(steps),
    totalM: steps.length ? steps[steps.length - 1].distM : 0,
    assumptions,
    sightSource: hasSight ? 'data' : 'estimated',
  }
}
