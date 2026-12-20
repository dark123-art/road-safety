'use client'

import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, ZoomControl, useMap } from 'react-leaflet'
import { PHONE_COLORS, type ReplayData } from './replay-data'

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const NAME: Record<string, string> = { pothole: 'Pothole', speed_breaker: 'Speed breaker', rough_patch: 'Rough road', bump: 'Bump', hazard: 'Hazard' }

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [24, 24], maxZoom: 18 })
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(map.getContainer())
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map])
  return null
}

export function ReplayMap({
  data,
  now,
  bike,
  warnedKey,
}: {
  data: ReplayData
  now: number
  bike: { lat: number; lon: number } | null
  /** Index of the known hazard being warned about now, or -1. */
  warnedKey: number
}) {
  const route = useMemo(() => data.path.map((p) => [p[1], p[2]] as [number, number]), [data])
  const done = useMemo(() => data.path.filter((p) => p[0] <= now).map((p) => [p[1], p[2]] as [number, number]), [data, now])
  const shown = data.detections.filter((d) => d[0] <= now)
  return (
    <MapContainer center={route[0] ?? [13.01, 80.25]} zoom={17} className="size-full" scrollWheelZoom={false} zoomControl={false} attributionControl>
      <ZoomControl position="bottomright" />
      <TileLayer url={OSM_TILES} attribution={ATTRIBUTION} maxZoom={19} />
      <Fit points={route} />
      <Polyline positions={route} pathOptions={{ color: '#9b948d', weight: 5, opacity: 0.45 }} />
      {done.length > 1 && <Polyline positions={done} pathOptions={{ color: '#C94A0C', weight: 5, opacity: 0.9 }} />}
      {data.known.map((k, i) => (
        <CircleMarker
          key={`k${i}`}
          center={[k[0], k[1]]}
          radius={i === warnedKey ? 13 : 8}
          pathOptions={{ color: '#CF3A2C', weight: i === warnedKey ? 3 : 1, fillColor: '#CF3A2C', fillOpacity: i === warnedKey ? 0.45 : 0.15 }}
        >
          <Tooltip>{`${NAME[k[2]] ?? 'Hazard'} found on the 6:01 pm ride`}</Tooltip>
        </CircleMarker>
      ))}
      {shown.map((d, i) => (
        <CircleMarker
          key={`d${i}`}
          center={[d[2], d[3]]}
          radius={now - d[0] < 1500 ? 9 : 5}
          pathOptions={{ color: '#fff', weight: 1.5, fillColor: PHONE_COLORS[d[1]], fillOpacity: 0.95 }}
        >
          <Tooltip>{`${data.phones[d[1]]} felt a ${(NAME[d[4]] ?? d[4]).toLowerCase()} at ${d[5]} km/h`}</Tooltip>
        </CircleMarker>
      ))}
      {bike && <CircleMarker center={[bike.lat, bike.lon]} radius={10} pathOptions={{ color: '#fff', weight: 3, fillColor: '#16191C', fillOpacity: 1 }} />}
    </MapContainer>
  )
}
