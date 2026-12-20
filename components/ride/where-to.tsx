'use client'

import { Flag, Loader2, MapPin, Navigation, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { btn } from '@/components/rs/states'
import { useHazards } from '@/hooks/use-hazards'
import { HAZARD_META } from '@/lib/hazard-meta'
import { currentPosition, fmtKm, fmtMin, nav, useNav, type Place } from '@/lib/nav'
import { onRoute, progress, type LatLon } from '@/lib/route-geo'
import { cn } from '@/lib/utils'

/** Hazards (not yet fixed) along the planned route, in route order. */
export function useRouteHazards() {
  const { route } = useNav()
  const { hazards } = useHazards()
  return useMemo(() => (route ? onRoute(route.path, route.cum, hazards.filter((h) => !h.fixed)) : []), [route, hazards])
}

/** "Where to?": search a place, plan a road route, and show how many hazards are on the way. */
export function WhereTo({ here }: { here: LatLon | null }) {
  const { route, loading, error } = useNav()
  const onWay = useRouteHazards()
  const [q, setQ] = useState('')
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const search = async (e: React.FormEvent) => {
    e.preventDefault()
    if (q.trim().length < 2) return
    setSearching(true)
    setSearchError(null)
    try {
      const found = await nav.search(q.trim(), here)
      setPlaces(found)
      if (!found.length) setSearchError('No places found. Try adding the area or city.')
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed')
    } finally {
      setSearching(false)
    }
  }

  const pick = async (p: Place) => {
    setPlaces(null)
    try {
      const from = here ?? (await currentPosition())
      await nav.go(p, from)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not plan the route')
    }
  }

  if (route) {
    const confirmed = onWay.filter((x) => x.hazard.confirmed).length
    return (
      <div className="flex flex-col gap-3 rounded-2xl border bg-muted/40 p-4">
        <div className="flex items-start gap-3">
          <Flag className="mt-0.5 size-5 shrink-0 text-primary-ink" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{route.to.name}</p>
            <p className="text-sm text-muted-foreground">{`${fmtKm(route.distanceM)} · about ${fmtMin(route.durationS)}`}</p>
          </div>
          <button type="button" onClick={nav.clear} aria-label="Clear destination" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent">
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <p className={cn('rounded-xl px-3 py-2 text-sm font-medium', onWay.length ? 'bg-danger/10 text-danger' : 'bg-safe/10 text-safe')}>
          {onWay.length
            ? `${onWay.length} ${onWay.length === 1 ? 'hazard' : 'hazards'} on the way${confirmed ? ` (${confirmed} confirmed)` : ''}. RoadSense will warn you before each one.`
            : 'No known hazards on this route yet. RoadSense will still feel the road for you.'}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={search} className="flex gap-2">
        <label htmlFor="where-to" className="sr-only">
          Where to?
        </label>
        <div className="relative flex-1">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            id="where-to"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Where to? (optional)"
            enterKeyHint="search"
            className="h-12 w-full rounded-xl border bg-background pl-9 pr-3 text-base"
          />
        </div>
        <button type="submit" disabled={searching || q.trim().length < 2} className={cn(btn.secondary, 'h-12 px-4')} aria-label="Search">
          {searching ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Search className="size-5" aria-hidden="true" />}
        </button>
      </form>
      {(searchError || error) && <p className="text-sm text-danger">{searchError || error}</p>}
      {loading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Planning the route…
        </p>
      )}
      {places && places.length > 0 && (
        <ul className="flex flex-col overflow-hidden rounded-xl border">
          {places.map((p, i) => (
            <li key={`${p.lat},${p.lon},${i}`} className="border-b last:border-b-0">
              <button type="button" onClick={() => void pick(p)} className="flex w-full items-start gap-3 px-3 py-3 text-left hover:bg-accent">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  {p.detail && <span className="block truncate text-xs text-muted-foreground">{p.detail}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** During a ride with a destination: distance left, the next hazard on the route, and arrival. */
export function NavStrip({ here }: { here: LatLon | null }) {
  const { route } = useNav()
  const onWay = useRouteHazards()
  const arrived = useRef(false)
  const pr = route && here ? progress(route.path, route.cum, here) : null

  useEffect(() => {
    arrived.current = false
  }, [route])

  useEffect(() => {
    if (!route || !pr || arrived.current) return
    if (pr.leftM < 40) {
      arrived.current = true
      toast.success(`You have arrived at ${route.to.name}`)
      try {
        const u = new SpeechSynthesisUtterance('You have arrived.')
        u.lang = 'en-IN'
        speechSynthesis.speak(u)
      } catch {}
      nav.clear()
    }
  }, [route, pr])

  if (!route) return null
  const next = pr ? onWay.find((x) => x.alongM > pr.alongM - 15) : undefined
  const offRoute = pr && pr.offM > 80

  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-card">
      <Navigation className="size-5 shrink-0 text-primary-ink" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="truncate font-semibold">{`To ${route.to.name}${pr ? ` · ${fmtKm(pr.leftM)} left` : ''}`}</p>
        <p className={cn('truncate', offRoute ? 'text-caution' : 'text-muted-foreground')}>
          {offRoute
            ? 'Off the route'
            : next && pr
              ? `Next hazard: ${HAZARD_META[next.hazard.type].label} in ${fmtKm(next.alongM - pr.alongM)}`
              : 'No more known hazards on the route'}
        </p>
      </div>
      {offRoute && here && (
        <button type="button" onClick={() => void nav.go(route.to, here)} className={cn(btn.secondary, 'h-11 shrink-0 px-3 text-sm')}>
          Re-route
        </button>
      )}
    </div>
  )
}
