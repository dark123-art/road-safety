import type { RawRide } from './engine'

/**
 * Raw ride CSV, the same layout as the first RoadSense app ("Download ride data (CSV)"),
 * so `node replay.js file.csv` reads files from this app and this app imports files from that one.
 */
const HEAD = 'kind,t,ax,ay,az,incl_gravity,gyro,filtered,shape,score,kmh,lat,lon,gps_acc,note'

export function rawRideToCsv(raw: RawRide): string {
  // The acceleration size is written as az with gravity added back (incl_gravity = 1).
  const rows = raw.t.map((t, i) =>
    ['S', t.toFixed(3), 0, 0, (raw.mag[i] + 9.81).toFixed(3), 1, (raw.gyro[i] ?? 0).toFixed(3), '', '', '', raw.kmh[i] ?? 0, raw.lat[i] ?? '', raw.lon[i] ?? '', '', ''].join(','),
  )
  return [HEAD, ...rows].join('\n')
}

export function parseRawRideCsv(text: string): RawRide | { error: string } {
  const lines = text.split(/\r?\n/)
  const head = (lines[0] ?? '').split(',').map((h) => h.trim())
  const col = (n: string) => head.indexOf(n)
  const need = ['kind', 't', 'ax', 'ay', 'az', 'incl_gravity', 'gyro', 'kmh', 'lat', 'lon']
  const missing = need.filter((n) => col(n) < 0)
  if (missing.length) return { error: `This is not a RoadSense raw ride file (missing columns: ${missing.join(', ')}).` }
  const I = Object.fromEntries(need.map((n) => [n, col(n)])) as Record<string, number>
  const ride: RawRide = { t: [], mag: [], gyro: [], kmh: [], lat: [], lon: [] }
  for (let n = 1; n < lines.length; n++) {
    const f = lines[n].split(',')
    if (f[I.kind] !== 'S') continue
    const t = +f[I.t]
    const ax = +f[I.ax]
    const ay = +f[I.ay]
    const az = +f[I.az]
    if (![t, ax, ay, az].every(Number.isFinite)) continue
    const lat = f[I.lat] === '' || f[I.lat] === undefined ? null : +f[I.lat]
    const lon = f[I.lon] === '' || f[I.lon] === undefined ? null : +f[I.lon]
    ride.t.push(t)
    ride.mag.push(Math.hypot(ax, ay, az) - (f[I.incl_gravity] === '1' ? 9.81 : 0))
    ride.gyro.push(+f[I.gyro] || 0)
    ride.kmh.push(+f[I.kmh] || 0)
    ride.lat.push(lat !== null && Number.isFinite(lat) ? lat : null)
    ride.lon.push(lon !== null && Number.isFinite(lon) ? lon : null)
  }
  if (!ride.t.length) return { error: 'No sensor rows (S) in the file.' }
  return ride
}
