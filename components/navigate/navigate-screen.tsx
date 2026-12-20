'use client'

import { ArrowLeft, Crosshair, Loader2, MapPin, Navigation, Search, ShieldCheck, Zap, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useRideContext } from '@/components/providers/ride-provider'
import { useHazards } from '@/hooks/use-hazards'
import { consent } from '@/lib/consent'
import { HAZARD_META } from '@/lib/hazard-meta'
import { currentPosition, fmtKm, fmtMin, nav, type NavRoute, type Place } from '@/lib/nav'
import { onRoute, type LatLon } from '@/lib/route-geo'
import type { Hazard, HazardType } from '@/lib/types'
import { cn } from '@/lib/utils'
import { PIN } from './pins'

const NavigateMap = dynamic(() => import('./navigate-map').then((m) => m.NavigateMap), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-muted" />,
})

const PLURAL: Record<HazardType, [string, string]> = {
  pothole: ['pothole', 'potholes'],
  speed_breaker: ['speed breaker', 'speed breakers'],
  rough_patch: ['rough patch', 'rough patches'],
  bump: ['bump', 'bumps'],
}

interface Option {
  route: NavRoute
  onWay: { hazard: Hazard; alongM: number }[]
}

function countText(onWay: Option['onWay']): string {
  if (!onWay.length) return 'No known hazards on this route'
  const n = new Map<HazardType, number>()
  for (const x of onWay) n.set(x.hazard.type, (n.get(x.hazard.type) ?? 0) + 1)
  const parts = [...n.entries()].sort((a, b) => b[1] - a[1]).map(([t, c]) => `${c} ${PLURAL[t][c === 1 ? 0 : 1]}`)
  return `On this route: ${parts.join(', ')}`
}

/**
 * Full-screen navigation: search a destination, compare routes by time and by hazards felt by riders,
 * and start the ride with warnings along the chosen route.
 */
export function NavigateScreen() {
  const router = useRouter()
  const ride = useRideContext()
  const { hazards } = useHazards()
  const [here, setHere] = useState<LatLon | null>(null)
  const [locating, setLocating] = useState(true)
  const [q, setQ] = useState('')
  const [suggest, setSuggest] = useState<Place[]>([])
  const [searching, setSearching] = useState(false)
  const [to, setTo] = useState<Place | null>(null)
  const [routes, setRoutes] = useState<NavRoute[]>([])
  const [planning, setPlanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState(0)
  const lastQuery = useRef('')

  const locate = useCallback(() => {
    setLocating(true)
    currentPosition()
      .then((p) => setHere(p))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLocating(false))
  }, [])

  useEffect(() => {
    if (ride.fix) {
      setHere([ride.fix.lat, ride.fix.lon])
      setLocating(false)
    } else locate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Suggestions while typing (after a short pause).
  useEffect(() => {
    if (to) return
    const text = q.trim()
    if (text.length < 3) {
      setSuggest([])
      return
    }
    const id = setTimeout(async () => {
      lastQuery.current = text
      setSearching(true)
      try {
        const found = await nav.search(text, here, true)
        if (lastQuery.current === text) setSuggest(found)
      } catch {
        /* keep the old list */
      } finally {
        setSearching(false)
      }
    }, 350)
    return () => clearTimeout(id)
  }, [q, here, to])

  const fullSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = q.trim()
    if (text.length < 2) return
    lastQuery.current = text
    setSearching(true)
    setError(null)
    try {
      const found = await nav.search(text, here)
      setSuggest(found)
      if (!found.length) setError('No places found. Try a nearby landmark, or add the area name.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed')
    } finally {
      setSearching(false)
    }
  }

  const choose = async (p: Place) => {
    setTo(p)
    setQ(p.name)
    setSuggest([])
    setRoutes([])
    setError(null)
    setPlanning(true)
    try {
      const from = here ?? (await currentPosition())
      setHere(from)
      setRoutes(await nav.plan(p, from))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not plan the route')
    } finally {
      setPlanning(false)
    }
  }

  const clearTo = () => {
    setTo(null)
    setRoutes([])
    setQ('')
    setError(null)
  }

  const live = useMemo(() => hazards.filter((h) => !h.fixed), [hazards])
  const options: Option[] = useMemo(() => routes.map((route) => ({ route, onWay: onRoute(route.path, route.cum, live) })), [routes, live])
  const fastest = options.length ? options.reduce((b, o, i) => (o.route.durationS < options[b].route.durationS ? i : b), 0) : -1
  const safest = options.length
    ? options.reduce((b, o, i) => {
        const d = o.onWay.length - options[b].onWay.length
        return d < 0 || (d === 0 && o.route.durationS < options[b].route.durationS) ? i : b
      }, 0)
    : -1

  // Start on the safest route.
  useEffect(() => {
    if (safest >= 0) setSelected(safest)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes])

  const opt = options[selected]
  const first = opt?.onWay[0]

  const start = () => {
    if (!opt) return
    nav.setRoute(opt.route)
    // Start inside this tap (phones only allow motion sensors from a tap), unless the privacy note is still to be read.
    if (!ride.running && consent.given()) ride.start()
    router.push('/ride')
    if (!consent.given()) toast('Read the short privacy note, then tap Start ride.')
  }

  const label = (i: number) => (i === safest && i === fastest ? 'Safe & fast' : i === safest ? 'Safe' : i === fastest ? 'Fast' : 'Other')

  return (
    <div className="fixed inset-0 z-[70] bg-background">
      <div className="absolute inset-0">
        <NavigateMap here={here} to={to} options={routes} selected={selected} onSelect={setSelected} hazards={opt ? opt.onWay.map((x) => x.hazard) : live} />
      </div>

      {/* Top: back, from and to */}
      <div className="absolute inset-x-0 top-0 z-[500] p-3 pt-[calc(0.75rem+var(--sat))]">
        <div className="mx-auto flex max-w-xl flex-col gap-2 rounded-2xl bg-card p-2 shadow-xl">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => router.back()} aria-label="Back" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent">
              <ArrowLeft className="size-5" aria-hidden="true" />
            </button>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex h-9 items-center gap-2 px-2 text-sm">
                <span className="size-2.5 shrink-0 rounded-full bg-[#1A73E8] ring-2 ring-[#1A73E8]/30" aria-hidden="true" />
                <span className="truncate text-muted-foreground">{locating ? 'Finding your location…' : here ? 'Your location' : 'Location not available'}</span>
              </div>
              <form onSubmit={fullSearch} className="flex items-center gap-2 border-t px-2">
                <MapPin className="size-4 shrink-0 text-danger" aria-hidden="true" />
                <label htmlFor="nav-to" className="sr-only">
                  Where to?
                </label>
                <input
                  id="nav-to"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value)
                    if (to) {
                      setTo(null)
                      setRoutes([])
                    }
                  }}
                  placeholder="Where to?"
                  enterKeyHint="search"
                  autoComplete="off"
                  className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
                />
                {q && (
                  <button type="button" onClick={clearTo} aria-label="Clear" className="flex size-9 items-center justify-center rounded-full hover:bg-accent">
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
                <button type="submit" aria-label="Search" className="flex size-9 items-center justify-center rounded-full hover:bg-accent">
                  {searching ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
                </button>
              </form>
            </div>
          </div>
          {suggest.length > 0 && !to && (
            <ul className="max-h-[45vh] overflow-y-auto border-t">
              {suggest.map((p, i) => (
                <li key={`${p.lat},${p.lon},${i}`}>
                  <button type="button" onClick={() => void choose(p)} className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-accent">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{p.name}</span>
                      {p.detail && <span className="block truncate text-xs text-muted-foreground">{p.detail}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {options.length > 0 && (
          <div className="mx-auto mt-2 flex max-w-xl gap-2 overflow-x-auto pb-1">
            {options.map((o, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSelected(i)}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-left shadow-lg',
                  i === selected ? 'bg-[#1a3a6b] text-white' : 'bg-card text-foreground',
                )}
              >
                {i === safest ? <ShieldCheck className="size-4" aria-hidden="true" /> : <Zap className="size-4" aria-hidden="true" />}
                <span className="flex flex-col leading-tight">
                  <span className="text-sm font-semibold">{label(i)}</span>
                  <span className={cn('text-xs', i === selected ? 'text-white/80' : 'text-muted-foreground')}>
                    {`${fmtKm(o.route.distanceM)} · ${fmtMin(o.route.durationS)} · ${o.onWay.length} ${o.onWay.length === 1 ? 'hazard' : 'hazards'}`}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Re-centre */}
      <button
        type="button"
        onClick={locate}
        aria-label="Find my location"
        className="absolute bottom-[calc(13rem+var(--sab))] right-3 z-[500] flex size-11 items-center justify-center rounded-full bg-card shadow-lg"
      >
        <Crosshair className="size-5" aria-hidden="true" />
      </button>

      {/* Bottom sheet */}
      <div className="absolute inset-x-0 bottom-0 z-[500] p-3 pb-[calc(0.75rem+var(--sab))]">
        <div className="mx-auto flex max-w-xl flex-col gap-3 rounded-2xl bg-card p-4 shadow-xl">
          {planning ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Finding routes…
            </p>
          ) : error ? (
            <p className="text-sm text-danger">{error}</p>
          ) : opt ? (
            <>
              <div className="flex items-start gap-3">
                <div className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', opt.onWay.length ? 'bg-danger/12 text-danger' : 'bg-safe/12 text-safe')}>
                  <Navigation className="size-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{countText(opt.onWay)}</p>
                  <p className="text-sm text-muted-foreground">
                    {first
                      ? `First: ${HAZARD_META[first.hazard.type].label.toLowerCase()} after ${fmtKm(first.alongM)} · slow to ${first.hazard.safeSpeedKmh} km/h`
                      : 'RoadSense will still feel the road and warn you about new hazards others find.'}
                  </p>
                </div>
              </div>
              {opt.onWay.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-hidden="true">
                  {(Object.keys(PIN) as HazardType[])
                    .filter((t) => opt.onWay.some((x) => x.hazard.type === t))
                    .map((t) => (
                      <span key={t} className="flex items-center gap-1.5 rounded-full bg-muted px-2 py-1 text-xs">
                        <span className="flex size-5 items-center justify-center rounded-full text-[9px] font-bold text-white" style={{ background: PIN[t].color }}>
                          {PIN[t].label}
                        </span>
                        {HAZARD_META[t].label}
                      </span>
                    ))}
                </div>
              )}
              <div className="flex items-center gap-3">
                <div className="flex min-w-0 flex-col">
                  <span className="text-lg font-bold">{fmtMin(opt.route.durationS)}</span>
                  <span className="text-xs text-muted-foreground">{fmtKm(opt.route.distanceM)}</span>
                </div>
                <button
                  type="button"
                  onClick={start}
                  className="ml-auto flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-[#1A73E8] text-base font-bold text-white shadow-lg active:scale-[0.98] sm:max-w-64"
                >
                  <Navigation className="size-5" fill="currentColor" aria-hidden="true" />
                  {ride.running ? 'GO' : 'START RIDE'}
                </button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Search where you are going. RoadSense compares the routes by the potholes, speed breakers and rough roads riders have felt on each.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
