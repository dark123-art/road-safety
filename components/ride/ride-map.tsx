'use client'

import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { LocateFixed } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import { useNav } from '@/lib/nav'
import { useHazards } from '@/hooks/use-hazards'
import { HAZARD_META } from '@/lib/hazard-meta'
import type { HazardType } from '@/lib/types'

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const COLOR: Record<HazardType, string> = {
  pothole: '#CF3A2C',
  speed_breaker: '#B9770E',
  rough_patch: '#C94A0C',
  bump: '#6B645D',
}

/** Keeps the map centred on the rider, until the rider drags it. */
function Follow({ pos, follow, onDrag }: { pos: [number, number] | null; follow: boolean; onDrag: () => void }) {
  const map = useMap()
  const first = useRef(true)
  useMapEvents({ dragstart: onDrag })
  useEffect(() => {
    if (!pos || !follow) return
    if (first.current) {
      map.setView(pos, 17, { animate: false })
      first.current = false
    } else map.panTo(pos, { animate: true, duration: 0.8 })
  }, [map, pos, follow])
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(map.getContainer())
    return () => ro.disconnect()
  }, [map])
  return null
}

/**
 * Navigation-style map for a running ride: follows the rider, shows hazards on the map and highlights
 * the one RoadSense is warning about (the spoken warning and the red banner come from the ride itself).
 */
export function RideMap({
  fix,
  aheadId,
}: {
  fix: { lat: number; lon: number; heading?: number | null } | null
  aheadId: string | null
}) {
  const { hazards } = useHazards()
  const { route } = useNav()
  const [follow, setFollow] = useState(true)
  const pos: [number, number] | null = fix ? [fix.lat, fix.lon] : null

  return (
    <div className="relative isolate h-[46vh] min-h-72 overflow-hidden rounded-2xl border">
      <MapContainer
        center={pos ?? [13.0827, 80.2707]}
        zoom={pos ? 17 : 12}
        className="size-full"
        zoomControl={false}
        attributionControl
        scrollWheelZoom={false}
      >
        <TileLayer url={OSM_TILES} attribution={ATTRIBUTION} maxZoom={19} />
        <ZoomControl position="bottomright" />
        <Follow pos={pos} follow={follow} onDrag={() => setFollow(false)} />
        {route && (
          <>
            <Polyline positions={route.path} pathOptions={{ color: '#ffffff', weight: 9, opacity: 0.9 }} interactive={false} />
            <Polyline positions={route.path} pathOptions={{ color: '#1A73E8', weight: 6, opacity: 0.95 }} interactive={false} />
            <CircleMarker center={[route.to.lat, route.to.lon]} radius={10} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#13875A', fillOpacity: 1 }}>
              <Tooltip>{route.to.name}</Tooltip>
            </CircleMarker>
          </>
        )}
        {hazards
          .filter((h) => !h.fixed)
          .map((h) => {
            const warned = h.id === aheadId
            return (
              <CircleMarker
                key={h.id}
                center={[h.lat, h.lon]}
                radius={warned ? 14 : h.confirmed ? 9 : 6}
                pathOptions={{
                  color: warned ? '#ffffff' : COLOR[h.type],
                  weight: warned ? 4 : 2,
                  fillColor: COLOR[h.type],
                  fillOpacity: h.confirmed ? 0.85 : 0.35,
                }}
              >
                <Tooltip>{`${HAZARD_META[h.type].label}${h.confirmed ? '' : ' (not yet confirmed)'}`}</Tooltip>
              </CircleMarker>
            )
          })}
        {pos && (
          <>
            <CircleMarker center={pos} radius={22} pathOptions={{ stroke: false, fillColor: '#C94A0C', fillOpacity: 0.18 }} interactive={false} />
            <CircleMarker center={pos} radius={9} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#C94A0C', fillOpacity: 1 }} interactive={false} />
          </>
        )}
      </MapContainer>
      {!pos && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] mx-auto w-fit rounded-full bg-card/95 px-3 py-1.5 text-sm shadow">
          Waiting for GPS…
        </div>
      )}
      {!follow && pos && (
        <button
          type="button"
          onClick={() => setFollow(true)}
          className="absolute bottom-3 left-3 z-[500] flex h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-medium shadow-lg"
        >
          <LocateFixed className="size-4" aria-hidden="true" />
          Follow me
        </button>
      )}
    </div>
  )
}

// Leaflet's default marker images are not used here; keep the import so CSS and types load.
void L
