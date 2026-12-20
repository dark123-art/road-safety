'use client'

import type L from 'leaflet'
import { Layers, LocateFixed, Minus, Plus, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/components/providers/app-provider'
import { useRideContext } from '@/components/providers/ride-provider'
import { ErrorState } from '@/components/rs/states'
import { useHazards } from '@/hooks/use-hazards'
import { location, useLocation } from '@/hooks/use-location'
import { hazardState } from '@/lib/risk'
import { cn } from '@/lib/utils'
import { DraggableSheet, type Snap } from './draggable-sheet'
import { HazardDetails, StretchDetails } from './hazard-details'
import { LazyRoadMap } from './lazy-road-map'
import type { MapFocus, MapSelection } from './road-map'

type Filter = 'all' | 'confirmed' | 'pending' | 'fixed' | 'overtake'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'pending', label: 'Pending' },
  { value: 'fixed', label: 'Fixed' },
  { value: 'overtake', label: 'Overtake risk' },
]


export function MapScreen() {
  const params = useSearchParams()
  const router = useRouter()
  const { audit } = useApp()
  const ride = useRideContext()
  const { hazards, error, mutate } = useHazards()
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<MapSelection | null>(null)
  const [focus, setFocus] = useState<MapFocus | null>(null)
  const [snap, setSnap] = useState<Snap>(0)
  const [legend, setLegend] = useState(false)
  const [map, setMap] = useState<L.Map | null>(null)

  const loc = useLocation()
  // You are here: the ride's GPS while riding, otherwise the phone's own position. Never a made-up spot.
  const rider = ride.running && ride.fix ? { lat: ride.fix.lat, lon: ride.fix.lon } : loc.here ? { lat: loc.here.lat, lon: loc.here.lon } : null
  const wantCentre = useRef(false)
  // A link to a hazard or stretch (from the Fix list) wins over flying to the rider.
  const centredOnce = useRef(Boolean(params.get('hazard') || params.get('stretch')))
  useEffect(() => {
    if (!rider) return
    // Fly to the rider when they asked (locate button), and once when the position first arrives.
    if (wantCentre.current || !centredOnce.current) {
      wantCentre.current = false
      centredOnce.current = true
      setFocus({ kind: 'point', lat: rider.lat, lon: rider.lon, zoom: 16 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rider?.lat, rider?.lon])
  useEffect(() => {
    if (loc.status === 'denied' && wantCentre.current) {
      wantCentre.current = false
      toast.error('Location is blocked for this site', { description: 'Allow it in the browser’s site settings, then tap the locate button again.' })
    }
  }, [loc.status])
  const centreOnMe = () => {
    if (rider) {
      setFocus({ kind: 'point', lat: rider.lat, lon: rider.lon, zoom: 16 })
      return
    }
    wantCentre.current = true
    location.request()
    toast('Finding your location…')
  }

  const visible = useMemo(() => {
    if (filter === 'all') return hazards
    if (filter === 'overtake') return []
    return hazards.filter((h) => hazardState(h) === filter)
  }, [hazards, filter])

  const counts = useMemo(() => {
    const c = { confirmed: 0, pending: 0, fixed: 0 }
    for (const h of hazards) c[hazardState(h)]++
    return c
  }, [hazards])

  const select = useCallback(
    (sel: MapSelection) => {
      setSelected(sel)
      setSnap(1)
      if (sel.kind === 'hazard') {
        const h = hazards.find((x) => x.id === sel.id)
        if (h) setFocus({ kind: 'point', lat: h.lat, lon: h.lon, zoom: 17 })
      } else {
        const s = audit.stretches.find((x) => x.id === sel.id)
        if (s) {
          const pts = audit.steps.filter((st) => st.distM >= s.startM && st.distM <= s.endM).map((st) => [st.lat, st.lon] as [number, number])
          setFocus({ kind: 'bounds', points: pts.length ? pts : [[s.startLat, s.startLon], [s.endLat, s.endLon]] })
        }
      }
    },
    [hazards, audit],
  )

  // Deep links from the Overtake and Fix list screens: /map?stretch=S1 or /map?hazard=h-001
  const linkedStretch = params.get('stretch')
  const linkedHazard = params.get('hazard')
  useEffect(() => {
    if (linkedStretch && audit.stretches.some((s) => s.id === linkedStretch)) {
      setFilter('all')
      select({ kind: 'stretch', id: linkedStretch })
    }
  }, [linkedStretch, audit.stretches, select])
  useEffect(() => {
    if (linkedHazard && hazards.some((h) => h.id === linkedHazard)) {
      setFilter('all')
      select({ kind: 'hazard', id: linkedHazard })
    }
    // Only react to the link, not every poll of the hazard list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedHazard, hazards.length > 0])

  const clear = () => {
    setSelected(null)
    setSnap(0)
    if (linkedHazard || linkedStretch) router.replace('/map', { scroll: false })
  }

  const hazard = selected?.kind === 'hazard' ? hazards.find((h) => h.id === selected.id) : undefined
  const stretch = selected?.kind === 'stretch' ? audit.stretches.find((s) => s.id === selected.id) : undefined
  const detail = hazard ? <HazardDetails hazard={hazard} /> : stretch ? <StretchDetails stretch={stretch} /> : null

  const summary = (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col">
        <p className="text-base font-semibold">{hazards.length} hazards on this road</p>
        <p className="text-sm text-muted-foreground">
          {counts.confirmed} confirmed · {counts.pending} pending · {counts.fixed} fixed · {audit.stretches.length} overtake stretches
        </p>
      </div>
    </div>
  )

  return (
    <div data-no-stagger className="relative -mx-4 -mb-28 -mt-4 h-[calc(100dvh-8rem-env(safe-area-inset-bottom))] overflow-hidden md:-mx-6 md:-mt-6 lg:-mx-10 lg:-mb-10 lg:-mt-8 lg:h-[calc(100dvh-4rem)]">
      <h1 className="sr-only">Road map</h1>
      <LazyRoadMap
        steps={audit.steps}
        hazards={visible}
        stretches={filter === 'all' || filter === 'overtake' ? audit.stretches : []}
        showPins={filter !== 'overtake'}
        dimRoad={filter !== 'all' && filter !== 'overtake'}
        selected={selected}
        onSelect={select}
        rider={rider}
        focus={focus}
        onMapReady={setMap}
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex items-start gap-2 p-3">
        <div role="group" aria-label="Filter the map" className="pointer-events-auto flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] [scrollbar-width:none] md:pr-0 md:[mask-image:none]">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => {
                setFilter(f.value)
                if (f.value !== filter) {
                  setSelected(null)
                  setSnap(0)
                }
              }}
              className={cn(
                'relative h-10 shrink-0 rounded-full border px-4 text-sm font-semibold shadow-float transition-colors',
                filter === f.value ? 'border-transparent text-primary-foreground' : 'bg-card text-foreground hover:bg-accent',
              )}
            >
              {filter === f.value && <motion.span layoutId="map-filter" className="absolute inset-0 rounded-full bg-primary" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
              <span className="relative">{f.label}</span>
            </button>
          ))}
        </div>
        <div className="pointer-events-auto flex flex-col gap-2">
          <MapButton label="Legend" pressed={legend} onClick={() => setLegend((l) => !l)}>
            <Layers className="size-5" aria-hidden="true" />
          </MapButton>
          <MapButton label="Show my location" onClick={centreOnMe}>
            <LocateFixed className="size-5" aria-hidden="true" />
          </MapButton>
          <MapButton label="Zoom in" onClick={() => map?.zoomIn()} className="hidden md:flex">
            <Plus className="size-5" aria-hidden="true" />
          </MapButton>
          <MapButton label="Zoom out" onClick={() => map?.zoomOut()} className="hidden md:flex">
            <Minus className="size-5" aria-hidden="true" />
          </MapButton>
        </div>
      </div>

      <AnimatePresence>
        {legend && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -6 }}
            className="absolute right-16 top-3 z-[600] flex w-56 origin-top-right flex-col gap-3 rounded-2xl border bg-popover p-4 text-sm shadow-float"
          >
            <p className="font-semibold">Road colour</p>
            <LegendLine className="bg-safe" label="Safe to overtake" />
            <LegendLine className="bg-caution" label="Some overtake risk" />
            <LegendLine className="bg-danger" label="High overtake risk" />
            <p className="pt-1 font-semibold">Pins</p>
            <LegendPin className="border-2 border-background bg-primary" label="Confirmed hazard" />
            <LegendPin className="border-2 border-dashed border-primary bg-card" label="Waiting for more riders" />
            <LegendPin className="border-2 border-safe bg-muted" label="Fixed" />
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="absolute inset-x-3 top-20 z-[600]">
          <ErrorState message={error.message} onRetry={() => void mutate()} />
        </div>
      )}

      {/* Phone: draggable sheet */}
      <div className="lg:hidden">
        <DraggableSheet snap={snap} onSnapChange={setSnap} header={detail ? null : summary}>
          {detail ? (
            <div className="flex flex-col gap-3">
              <button type="button" onClick={clear} className="flex h-10 items-center gap-1.5 self-end rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-accent">
                <X className="size-4" aria-hidden="true" />
                Close
              </button>
              {detail}
            </div>
          ) : (
            <p className="pt-2 text-sm leading-relaxed text-muted-foreground">Tap a pin or an S label to see what riders felt there and what to fix.</p>
          )}
        </DraggableSheet>
      </div>

      {/* Desktop: side panel */}
      <AnimatePresence>
        {detail && (
          <motion.aside
            key={selected?.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            aria-label="Selected item"
            className="absolute bottom-4 right-4 top-20 z-[600] hidden w-[380px] flex-col overflow-y-auto rounded-3xl border bg-popover p-5 text-popover-foreground shadow-float lg:flex"
          >
            <button type="button" onClick={clear} aria-label="Close details" className="flex size-10 items-center justify-center self-end rounded-xl text-muted-foreground hover:bg-accent">
              <X className="size-5" aria-hidden="true" />
            </button>
            {detail}
          </motion.aside>
        )}
      </AnimatePresence>
      {!detail && (
        <div className="absolute bottom-4 left-4 z-[500] hidden rounded-2xl border bg-popover px-4 py-3 shadow-float lg:block">{summary}</div>
      )}
    </div>
  )
}

function MapButton({
  label,
  onClick,
  pressed,
  className,
  children,
}: {
  label: string
  onClick: () => void
  pressed?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'flex size-11 items-center justify-center rounded-full border bg-card shadow-float transition-colors hover:bg-accent active:scale-95',
        pressed && 'bg-primary text-primary-foreground hover:bg-primary',
        className,
      )}
    >
      {children}
    </button>
  )
}

function LegendLine({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className={cn('h-1.5 w-7 rounded-full', className)} aria-hidden="true" />
      {label}
    </span>
  )
}

function LegendPin({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className={cn('size-5 rounded-full', className)} aria-hidden="true" />
      {label}
    </span>
  )
}
