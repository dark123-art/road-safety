import { NextResponse } from 'next/server'
import { clientIp, limited } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const pair = (s: string | null) => {
  const v = (s ?? '').split(',').map(Number)
  return v.length === 2 && v.every(Number.isFinite) && Math.abs(v[0]) <= 90 && Math.abs(v[1]) <= 180 ? (v as [number, number]) : null
}

/**
 * GET /api/route?from=<lat,lon>&to=<lat,lon>  A road route from the OSRM open routing service.
 * Returns the path as [lat, lon] points, its length and the expected time.
 */
export async function GET(request: Request) {
  if (limited(`route:${clientIp(request)}`, 20, 60_000)) return NextResponse.json({ error: 'Too many route requests, wait a minute' }, { status: 429 })
  const url = new URL(request.url)
  const from = pair(url.searchParams.get('from'))
  const to = pair(url.searchParams.get('to'))
  if (!from || !to) return NextResponse.json({ error: 'Bad from or to' }, { status: 400 })
  const osrm = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&alternatives=3`
  try {
    const res = await fetch(osrm, {
      headers: { 'User-Agent': 'RoadSense/1.0 (https://github.com/dark123-art/road-safety)' },
      signal: AbortSignal.timeout(8000),
    })
    const body = (await res.json()) as { code: string; routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] }
    const r = body.routes?.[0]
    if (!res.ok || body.code !== 'Ok' || !r) return NextResponse.json({ error: 'No road route found' }, { status: 404 })
    const routes = (body.routes ?? []).slice(0, 3).map((x) => ({
      path: x.geometry.coordinates.map(([lon, lat]) => [+lat.toFixed(6), +lon.toFixed(6)]),
      distanceM: Math.round(x.distance),
      durationS: Math.round(x.duration),
    }))
    // The first route is also given at the top level, for older app versions.
    return NextResponse.json({ ...routes[0], routes })
  } catch {
    return NextResponse.json({ error: 'The route service did not answer. Check your signal and try again.' }, { status: 502 })
  }
}
