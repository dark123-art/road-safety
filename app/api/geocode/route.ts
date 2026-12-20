import { NextResponse } from 'next/server'
import { clientIp, limited } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const UA = 'RoadSense/1.0 (road safety hackathon; https://github.com/dark123-art/road-safety)'

export interface Place {
  name: string
  detail: string
  lat: number
  lon: number
}

async function get(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' }, signal: AbortSignal.timeout(6000) })
  if (!res.ok) throw new Error(`${res.status}`)
  return res.json()
}

/** Nominatim (OpenStreetMap search). */
async function nominatim(q: string, near: [number, number] | null): Promise<Place[]> {
  const p = new URLSearchParams({ q, format: 'jsonv2', limit: '6', countrycodes: 'in' })
  if (near) {
    const [lat, lon] = near
    p.set('viewbox', `${lon - 0.5},${lat + 0.5},${lon + 0.5},${lat - 0.5}`)
  }
  const rows = (await get(`https://nominatim.openstreetmap.org/search?${p}`)) as { lat: string; lon: string; name?: string; display_name: string }[]
  return rows.map((r) => {
    const parts = r.display_name.split(',').map((s) => s.trim())
    return { name: r.name || parts[0], detail: parts.slice(1, 4).join(', '), lat: Number(r.lat), lon: Number(r.lon) }
  })
}

/** Photon (OpenStreetMap search by Komoot), used if Nominatim fails. */
async function photon(q: string, near: [number, number] | null): Promise<Place[]> {
  const p = new URLSearchParams({ q, limit: '6', lang: 'en' })
  if (near) {
    p.set('lat', String(near[0]))
    p.set('lon', String(near[1]))
  }
  const res = (await get(`https://photon.komoot.io/api/?${p}`)) as {
    features: { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }[]
  }
  return res.features.map((f) => {
    const pr = f.properties
    return {
      name: pr.name || pr.street || 'Place',
      detail: [pr.street, pr.city || pr.district, pr.state].filter(Boolean).join(', '),
      lat: f.geometry.coordinates[1],
      lon: f.geometry.coordinates[0],
    }
  })
}

const key = (p: Place) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`

/**
 * GET /api/geocode?q=<text>&near=<lat,lon>[&quick=1]  Places matching the text, nearest area first.
 * quick=1 (suggestions while typing) uses Photon only, which allows that. Otherwise both searches run
 * and their results are merged: Photon finds misspelt and partial names, Nominatim exact addresses.
 */
export async function GET(request: Request) {
  if (limited(`geocode:${clientIp(request)}`, 60, 60_000)) return NextResponse.json({ error: 'Too many searches, wait a minute' }, { status: 429 })
  const url = new URL(request.url)
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120)
  if (q.length < 2) return NextResponse.json({ places: [] })
  const nearRaw = url.searchParams.get('near')?.split(',').map(Number)
  const near = nearRaw && nearRaw.length === 2 && nearRaw.every(Number.isFinite) ? (nearRaw as [number, number]) : null
  const quick = url.searchParams.get('quick') === '1'
  const sources = quick ? [photon(q, near)] : [photon(q, near), nominatim(q, near)]
  const results = await Promise.allSettled(sources)
  const seen = new Set<string>()
  const places: Place[] = []
  for (const r of results) {
    if (r.status !== 'fulfilled') continue
    for (const p of r.value) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || seen.has(key(p))) continue
      seen.add(key(p))
      places.push(p)
    }
  }
  return NextResponse.json({ places: places.slice(0, 8) })
}
