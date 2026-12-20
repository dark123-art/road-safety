'use client'

import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { HAZARD_META } from '@/lib/hazard-meta'
import type { NavRoute, Place } from '@/lib/nav'
import type { LatLon } from '@/lib/route-geo'
import type { Hazard, HazardType } from '@/lib/types'
import { PIN } from './pins'

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'


const icons = new Map<string, L.DivIcon>()
function pinIcon(type: HazardType, confirmed: boolean): L.DivIcon {
  const k = type + confirmed
  let i = icons.get(k)
  if (!i) {
    const p = PIN[type]
    i = L.divIcon({
      className: '',
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      html: `<div style="width:30px;height:30px;border-radius:9999px;background:${p.color};opacity:${confirmed ? 1 : 0.75};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font:700 11px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.45)">${p.label}</div>`,
    })
    icons.set(k, i)
  }
  return i
}

const destIcon = L.divIcon({
  className: '',
  iconSize: [28, 36],
  iconAnchor: [14, 34],
  html: '<svg width="28" height="36" viewBox="0 0 28 36"><path d="M14 35s12-12.4 12-21A12 12 0 0 0 2 14c0 8.6 12 21 12 21z" fill="#CF3A2C" stroke="#fff" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="#fff"/></svg>',
})

function Fit({ points, here }: { points: LatLon[]; here: LatLon | null }) {
  const map = useMap()
  const key = points.length ? `${points[0]}|${points[points.length - 1]}|${points.length}` : here ? `${here}` : ''
  useEffect(() => {
    if (points.length > 1) map.fitBounds(L.latLngBounds(points), { paddingTopLeft: [24, 150], paddingBottomRight: [24, 230], maxZoom: 17 })
    else if (here) map.setView(here, 15)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key])
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(map.getContainer())
    return () => ro.disconnect()
  }, [map])
  return null
}

export function NavigateMap({
  here,
  to,
  options,
  selected,
  onSelect,
  hazards,
}: {
  here: LatLon | null
  to: Place | null
  options: NavRoute[]
  selected: number
  onSelect: (i: number) => void
  hazards: Hazard[]
}) {
  const all = useMemo(() => options.flatMap((o) => o.path), [options])
  return (
    <MapContainer center={here ?? [13.0827, 80.2707]} zoom={here ? 15 : 12} className="size-full" zoomControl={false} attributionControl>
      <TileLayer url={OSM_TILES} attribution={ATTRIBUTION} maxZoom={19} />
      <Fit points={all} here={here} />
      {options.map((o, i) =>
        i === selected ? null : (
          <Polyline
            key={`alt${i}`}
            positions={o.path}
            pathOptions={{ color: '#8d96a0', weight: 7, opacity: 0.85 }}
            eventHandlers={{ click: () => onSelect(i) }}
          />
        ),
      )}
      {options[selected] && (
        <>
          <Polyline positions={options[selected].path} pathOptions={{ color: '#ffffff', weight: 10, opacity: 0.95 }} interactive={false} />
          <Polyline positions={options[selected].path} pathOptions={{ color: '#1a3a6b', weight: 6, opacity: 1 }} interactive={false} />
        </>
      )}
      {hazards.map((h) => (
        <Marker key={h.id} position={[h.lat, h.lon]} icon={pinIcon(h.type, h.confirmed)}>
          <Tooltip>{`${HAZARD_META[h.type].label}${h.confirmed ? '' : ' (not yet confirmed)'} · slow to ${h.safeSpeedKmh} km/h`}</Tooltip>
        </Marker>
      ))}
      {here && (
        <>
          <CircleMarker center={here} radius={18} pathOptions={{ stroke: false, fillColor: '#1A73E8', fillOpacity: 0.18 }} interactive={false} />
          <CircleMarker center={here} radius={8} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#1A73E8', fillOpacity: 1 }} interactive={false} />
        </>
      )}
      {to && <Marker position={[to.lat, to.lon]} icon={destIcon} />}
    </MapContainer>
  )
}
