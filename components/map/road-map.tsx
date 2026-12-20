'use client'

import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useTheme } from 'next-themes'
import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet'
import { HAZARD_META } from '@/lib/hazard-meta'
import { hazardState, roadSegments } from '@/lib/risk'
import type { AuditStep, Hazard, Stretch } from '@/lib/types'
import { cn } from '@/lib/utils'

export type MapFocus =
  | { kind: 'point'; lat: number; lon: number; zoom?: number }
  | { kind: 'bounds'; points: [number, number][] }

export type MapSelection = { kind: 'hazard' | 'stretch'; id: string }

export interface RoadMapProps {
  steps: AuditStep[]
  hazards: Hazard[]
  stretches: Stretch[]
  showPins?: boolean
  showStretches?: boolean
  dimRoad?: boolean
  selected?: MapSelection | null
  onSelect?: (sel: MapSelection) => void
  rider?: { lat: number; lon: number } | null
  focus?: MapFocus | null
  interactive?: boolean
  className?: string
  onMapReady?: (map: L.Map) => void
}

// CARTO basemaps now require a key; OSM tiles are darkened with a CSS filter in dark mode (see globals.css).
const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const TILES = { dark: OSM_TILES, light: OSM_TILES }
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const CHENNAI: [number, number] = [12.98, 80.245]

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function Controller({ focus }: { focus?: MapFocus | null }) {
  const map = useMap()
  useEffect(() => {
    if (!focus) return
    const duration = prefersReducedMotion() ? 0 : 0.9
    if (focus.kind === 'point') map.flyTo([focus.lat, focus.lon], focus.zoom ?? 16, { duration, animate: duration > 0 })
    else if (focus.points.length) map.flyToBounds(L.latLngBounds(focus.points), { padding: [48, 48], duration, animate: duration > 0 })
  }, [focus, map])

  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(map.getContainer())
    return () => ro.disconnect()
  }, [map])
  return null
}

function pinIcon(h: Hazard, index: number, selected: boolean) {
  const state = hazardState(h)
  const letter = HAZARD_META[h.type].letter
  const delay = Math.min(index * 22, 700)
  return L.divIcon({
    className: 'rs-pin-wrap',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div class="rs-pin rs-pin--${state}${selected ? ' rs-pin--selected' : ''}" style="animation-delay:${delay}ms">${letter}${
      state === 'fixed' ? '<span class="rs-pin__tick" aria-hidden="true">&#10003;</span>' : ''
    }</div>`,
  })
}

function stretchIcon(s: Stretch, selected: boolean) {
  return L.divIcon({
    className: 'rs-pin-wrap',
    iconSize: [40, 24],
    iconAnchor: [20, 12],
    html: `<div class="rs-stretch-label${selected ? ' rs-stretch-label--selected' : ''}">${s.id}</div>`,
  })
}

const riderIcon = L.divIcon({ className: 'rs-pin-wrap', iconSize: [18, 18], iconAnchor: [9, 9], html: '<div class="rs-rider"></div>' })

function Ready({ onMapReady }: { onMapReady?: (map: L.Map) => void }) {
  const map = useMap()
  useEffect(() => {
    onMapReady?.(map)
  }, [map, onMapReady])
  return null
}

export function RoadMap({
  steps,
  hazards,
  stretches,
  showPins = true,
  showStretches = true,
  dimRoad = false,
  selected,
  onSelect,
  rider,
  focus,
  interactive = true,
  className,
  onMapReady,
}: RoadMapProps) {
  const { resolvedTheme } = useTheme()
  const tiles = resolvedTheme === 'light' ? TILES.light : TILES.dark
  const segments = useMemo(() => roadSegments(steps), [steps])
  const bounds = useMemo(() => {
    if (!steps.length) return undefined
    return L.latLngBounds(steps.map((s) => [s.lat, s.lon] as [number, number]))
  }, [steps])

  const selectedStretch = selected?.kind === 'stretch' ? stretches.find((s) => s.id === selected.id) : undefined
  const selectedLine = useMemo(() => {
    if (!selectedStretch) return null
    return steps.filter((s) => s.distM >= selectedStretch.startM && s.distM <= selectedStretch.endM).map((s) => [s.lat, s.lon] as [number, number])
  }, [selectedStretch, steps])

  return (
    <MapContainer
      bounds={bounds}
      boundsOptions={{ padding: [32, 32] }}
      center={bounds ? undefined : CHENNAI}
      zoom={bounds ? undefined : 12}
      className={cn('size-full', className)}
      zoomControl={false}
      attributionControl
      dragging={interactive}
      scrollWheelZoom={interactive}
      doubleClickZoom={interactive}
      touchZoom={interactive}
      boxZoom={interactive}
      keyboard={interactive}
      zoomSnap={0.5}
    >
      <TileLayer key={tiles} url={tiles} attribution={ATTRIBUTION} maxZoom={19} className="rs-tiles" />
      <Controller focus={focus} />
      <Ready onMapReady={onMapReady} />

      {segments.map((seg, i) => (
        <Polyline
          key={`c-${i}`}
          positions={seg.points}
          interactive={false}
          className="rs-road rs-road--casing"
          pathOptions={{ weight: 10, opacity: dimRoad ? 0.5 : 1 }}
        />
      ))}
      {segments.map((seg, i) => (
        <Polyline
          key={`r-${i}-${seg.band}`}
          positions={seg.points}
          interactive={false}
          // Leaflet reads className only when the line is created (pathOptions cannot change it), hence the key.
          className={`rs-road rs-road--${seg.band}`}
          pathOptions={{ weight: 5, opacity: dimRoad ? 0.45 : 1 }}
        />
      ))}
      {selectedLine && selectedLine.length > 1 && (
        <Polyline positions={selectedLine} interactive={false} className="rs-road rs-road--selected" pathOptions={{ weight: 12 }} />
      )}

      {showStretches &&
        stretches.slice(0, 3).map((s) => {
          const mid = steps.find((st) => st.distM >= (s.startM + s.endM) / 2) ?? { lat: s.startLat, lon: s.startLon }
          return (
            <Marker
              key={s.id}
              position={[mid.lat, mid.lon]}
              icon={stretchIcon(s, selected?.kind === 'stretch' && selected.id === s.id)}
              title={`Overtaking stretch ${s.id}, ${Math.round(s.meanSqueezePct)}% squeeze chance`}
              alt={`Stretch ${s.id}`}
              keyboard={interactive}
              interactive={Boolean(onSelect)}
              zIndexOffset={500}
              eventHandlers={{ click: () => onSelect?.({ kind: 'stretch', id: s.id }) }}
            />
          )
        })}

      {showPins &&
        hazards.map((h, i) => {
          const isSel = selected?.kind === 'hazard' && selected.id === h.id
          return (
            <Marker
              key={h.id}
              position={[h.lat, h.lon]}
              icon={pinIcon(h, i, isSel)}
              title={`${HAZARD_META[h.type].label}, ${hazardState(h)}, ${h.place}`}
              alt={HAZARD_META[h.type].label}
              keyboard={interactive}
              interactive={Boolean(onSelect)}
              zIndexOffset={isSel ? 1000 : 0}
              eventHandlers={{ click: () => onSelect?.({ kind: 'hazard', id: h.id }) }}
            />
          )
        })}

      {rider && <Marker position={[rider.lat, rider.lon]} icon={riderIcon} interactive={false} zIndexOffset={2000} />}
    </MapContainer>
  )
}
