'use client'

import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useMemo, useRef } from 'react'
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { HAZARD_META } from '@/lib/hazard-meta'
import type { DetectionSummary } from '@/lib/detections/store'

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const CHENNAI: [number, number] = [12.98, 80.245]

export interface DetectionsMapProps {
  detections: DetectionSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** Change this number to fit the map to the current detections (e.g. after a filter change). */
  fitKey: number
  /** The phone's position, drawn as "you are here". */
  me?: { lat: number; lon: number } | null
  /** Change `key` to fly the map to this point. */
  centre?: { lat: number; lon: number; key: number } | null
}

function Centre({ centre }: { centre?: DetectionsMapProps['centre'] }) {
  const map = useMap()
  useEffect(() => {
    if (centre) map.flyTo([centre.lat, centre.lon], Math.max(map.getZoom(), 16), { duration: 0.6 })
    // Fly only when asked again (key), not when the position updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centre?.key, map])
  return null
}

function Fit({ points, fitKey }: { points: [number, number][]; fitKey: number }) {
  const map = useMap()
  const pointsRef = useRef(points)
  pointsRef.current = points
  useEffect(() => {
    const pts = pointsRef.current
    if (!pts.length) return
    if (pts.length === 1) map.setView(pts[0], 17)
    else map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 17 })
  }, [fitKey, map])
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(map.getContainer())
    return () => ro.disconnect()
  }, [map])
  return null
}

function FlyTo({ target }: { target: [number, number] | null }) {
  const map = useMap()
  useEffect(() => {
    if (target) map.flyTo(target, Math.max(map.getZoom(), 17), { duration: 0.6 })
  }, [target, map])
  return null
}

export function DetectionsMap({ detections, selectedId, onSelect, fitKey, me, centre }: DetectionsMapProps) {
  const placed = useMemo(() => detections.filter((d) => d.lat !== null && d.lon !== null), [detections])
  const points = useMemo(() => placed.map((d) => [d.lat, d.lon] as [number, number]), [placed])
  const selected = placed.find((d) => d.id === selectedId)
  const target = useMemo<[number, number] | null>(
    () => (selected ? [selected.lat as number, selected.lon as number] : null),
    // Fly only when the selection changes, not on every sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedId],
  )

  return (
    <MapContainer center={CHENNAI} zoom={12} className="size-full" zoomControl attributionControl zoomSnap={0.5}>
      <TileLayer url={OSM_TILES} attribution={ATTRIBUTION} maxZoom={19} className="rs-tiles" />
      <Fit points={points} fitKey={fitKey} />
      <FlyTo target={target} />
      <Centre centre={centre} />
      {placed.map((d) => {
        const isSel = d.id === selectedId
        const cls = [
          'rs-det',
          `rs-det--${d.type}`,
          d.label ? `rs-det--${d.label}` : '',
          isSel ? 'rs-det--selected' : '',
          d.mine ? '' : 'rs-det--other',
        ].join(' ')
        return (
          <CircleMarker
            key={`${d.id}-${d.label ?? ''}-${isSel ? 1 : 0}`}
            center={[d.lat as number, d.lon as number]}
            radius={isSel ? 11 : 7}
            className={cls}
            eventHandlers={{ click: () => onSelect(d.id) }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              {`${HAZARD_META[d.type].label} · ${d.jolt.toFixed(1)} m/s² · ${new Date(d.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`}
            </Tooltip>
          </CircleMarker>
        )
      })}
      {me && (
        <CircleMarker center={[me.lat, me.lon]} radius={8} interactive={false} className="rs-me">
          <Tooltip permanent={false}>You are here</Tooltip>
        </CircleMarker>
      )}
    </MapContainer>
  )
}
