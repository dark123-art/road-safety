'use client'

import { Check, CloudOff, CloudUpload, Download, ExternalLink, History, LocateFixed, RefreshCw, SlidersHorizontal, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useDetections } from '@/components/providers/detections-sync'
import { location, useLocation } from '@/hooks/use-location'
import { Chip } from '@/components/rs/chips'
import { HazardBadge } from '@/components/rs/hazard-icon'
import { Segmented } from '@/components/rs/segmented'
import { Card, EmptyState, PageHeader, Skeleton, btn } from '@/components/rs/states'
import { ToggleRow } from '@/components/rs/toggle-row'
import { downloadText, toCsv } from '@/lib/csv'
import { unpackClip } from '@/lib/detections/clip'
import { detectionsStore, type DetectionSummary } from '@/lib/detections/store'
import type { StoredLabel } from '@/lib/detections/types'
import type { SignalClip } from '@/lib/detector/engine'
import { HAZARD_META, HAZARD_TYPES } from '@/lib/hazard-meta'
import type { HazardType, PhonePosition } from '@/lib/types'
import { cn } from '@/lib/utils'
import { SignalChart } from './signal-chart'
import { TapCheck } from './tap-check'

const DetectionsMap = dynamic(() => import('./detections-map').then((m) => m.DetectionsMap), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
})

type Who = 'all' | 'mine'
type Period = 'today' | '7d' | '30d' | 'all'
type LabelFilter = 'all' | 'real' | 'false' | 'none'
type MountFilter = 'all' | PhonePosition

const PAGE = 60
const DAY = 864e5

const DOT: Record<HazardType, string> = {
  pothole: 'bg-danger',
  speed_breaker: 'bg-rider',
  rough_patch: 'bg-caution',
  bump: 'bg-muted-foreground',
}

const when = (t: number) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

function since(period: Period): number {
  if (period === 'all') return 0
  if (period === 'today') {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }
  return Date.now() - (period === '7d' ? 7 : 30) * DAY
}

function LabelButtons({ d, size = 'md' }: { d: DetectionSummary; size?: 'md' | 'sm' }) {
  if (!d.mine) return <span className="text-xs text-muted-foreground">{d.label ? `Marked ${d.label === 'real' ? 'Real' : 'False'} by its rider` : 'Only its rider can mark it'}</span>
  const set = (label: StoredLabel) => void detectionsStore.label(d.id, d.label === label ? null : label)
  const base = cn('flex flex-1 items-center justify-center gap-1.5 rounded-xl border font-semibold transition-colors active:scale-[0.98]', size === 'md' ? 'h-11 text-sm' : 'h-9 text-xs')
  return (
    <div className="flex gap-2" role="group" aria-label={`Was this ${HAZARD_META[d.type].label.toLowerCase()} real?`}>
      <button type="button" aria-pressed={d.label === 'real'} onClick={() => set('real')} className={cn(base, d.label === 'real' ? 'border-safe bg-safe text-on-signal' : 'bg-card hover:bg-accent')}>
        <Check className="size-4" aria-hidden="true" />
        Real
      </button>
      <button type="button" aria-pressed={d.label === 'false'} onClick={() => set('false')} className={cn(base, d.label === 'false' ? 'border-danger bg-danger text-on-signal' : 'bg-card hover:bg-accent')}>
        <X className="size-4" aria-hidden="true" />
        False
      </button>
    </div>
  )
}

function SourceChip({ d }: { d: DetectionSummary }) {
  if (d.source === 'demo') return <Chip tone="primary">Demo</Chip>
  if (d.source === 'test') return <Chip tone="caution">Test</Chip>
  return null
}

function Details({ d, onClose }: { d: DetectionSummary; onClose: () => void }) {
  const [clip, setClip] = useState<SignalClip | null | 'loading'>('loading')
  const [wide, setWide] = useState(false)
  useEffect(() => {
    let live = true
    setClip('loading')
    detectionsStore.clipFor(d.id).then((c) => live && setClip(c ? unpackClip(c) : null))
    return () => {
      live = false
    }
    // Reload only for another detection (or once its clip arrives).
  }, [d.id, d.hasClip])
  return (
    <Card className="flex flex-col gap-4 p-4" aria-label="Selected detection">
      <div className="flex items-start gap-3">
        <HazardBadge kind={d.type} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {HAZARD_META[d.type].label}
            <SourceChip d={d} />
          </span>
          <span className="text-sm text-muted-foreground">{when(d.at)}</span>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details" className="flex size-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        {[
          ['Jolt', `${d.jolt.toFixed(1)} m/s²`],
          ['Score', `${d.score.toFixed(1)} / ${d.thr.toFixed(1)}`],
          ['Speed', `${d.speedKmh} km/h`],
          ['Phone', { handlebar: 'Handlebar', pocket: 'Pocket', bag: 'Bag' }[d.mount]],
          ['Sensitivity', d.sensitivity[0].toUpperCase() + d.sensitivity.slice(1)],
          ['GPS', d.gpsAccM === null ? '–' : `±${d.gpsAccM} m`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-muted px-3 py-2">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {clip === 'loading' ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : clip ? (
        <div className="flex flex-col gap-1">
          <SignalChart clip={clip} from={wide ? -6 : -1.5} />
          <button type="button" onClick={() => setWide((w) => !w)} className="self-start text-xs font-medium text-primary-ink underline-offset-2 hover:underline">
            {wide ? 'Show the jolt only' : 'Show the 6 s before it'}
          </button>
        </div>
      ) : (
        <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">No signal clip stored for this detection.</p>
      )}
      <LabelButtons d={d} />
      {d.lat !== null && d.lon !== null ? (
        <a href={`https://www.google.com/maps?q=${d.lat.toFixed(6)},${d.lon.toFixed(6)}`} target="_blank" rel="noopener noreferrer" className={cn(btn.secondary, 'w-full')}>
          <ExternalLink className="size-4" aria-hidden="true" />
          {`${d.lat.toFixed(5)}, ${d.lon.toFixed(5)}`}
        </a>
      ) : (
        <p className="text-sm text-muted-foreground">No position: GPS was not ready (test mode works without it).</p>
      )}
    </Card>
  )
}

export function DetectionsScreen() {
  const st = useDetections()
  const [who, setWho] = useState<Who>('all')
  const [period, setPeriod] = useState<Period>('all')
  const [label, setLabel] = useState<LabelFilter>('all')
  const [mount, setMount] = useState<MountFilter>('all')
  const [types, setTypes] = useState<Set<HazardType>>(() => new Set(HAZARD_TYPES))
  const [showTest, setShowTest] = useState(false)
  const [showDemo, setShowDemo] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [fitKey, setFitKey] = useState(0)
  const fittedOnce = useRef(false)
  const loc = useLocation()
  const [centre, setCentre] = useState<{ lat: number; lon: number; key: number } | null>(null)
  const wantCentre = useRef(false)
  useEffect(() => {
    if (wantCentre.current && loc.here) {
      wantCentre.current = false
      setCentre({ lat: loc.here.lat, lon: loc.here.lon, key: Date.now() })
    }
    if (wantCentre.current && loc.status === 'denied') {
      wantCentre.current = false
      toast.error('Location is blocked for this site', { description: 'Allow it in the browser’s site settings, then try again.' })
    }
  }, [loc.here, loc.status])
  const centreOnMe = () => {
    wantCentre.current = true
    if (loc.here) setCentre({ lat: loc.here.lat, lon: loc.here.lon, key: Date.now() })
    else location.request()
  }

  const filtered = useMemo(() => {
    const from = since(period)
    return st.items.filter(
      (d) =>
        d.at >= from &&
        (who === 'all' || d.mine) &&
        types.has(d.type) &&
        (mount === 'all' || d.mount === mount) &&
        (label === 'all' || (label === 'none' ? d.label === null : d.label === label)) &&
        (d.source === 'phone' || (d.source === 'test' && showTest) || (d.source === 'demo' && showDemo)),
    )
  }, [st.items, who, period, types, mount, label, showTest, showDemo])

  // Fit the map when the filters change, and once when the first detections load.
  useEffect(() => {
    setFitKey((k) => k + 1)
    setShown(PAGE)
  }, [who, period, types, mount, label, showTest, showDemo])
  useEffect(() => {
    if (!fittedOnce.current && filtered.length) {
      fittedOnce.current = true
      setFitKey((k) => k + 1)
    }
  }, [filtered.length])

  const counts = useMemo(() => {
    const c = { real: 0, false: 0, none: 0, placed: 0 }
    for (const d of filtered) {
      if (d.label === 'real') c.real++
      else if (d.label === 'false') c.false++
      else c.none++
      if (d.lat !== null) c.placed++
    }
    return c
  }, [filtered])
  const hidden = st.items.filter((d) => (d.source === 'demo' && !showDemo) || (d.source === 'test' && !showTest)).length
  const selected = st.items.find((d) => d.id === selectedId) ?? null

  const toggleType = (t: HazardType) =>
    setTypes((prev) => {
      const next = new Set(prev)
      if (next.has(t) && next.size > 1) next.delete(t)
      else next.add(t)
      return next
    })

  const exportCsv = () => {
    downloadText(
      `roadsense-detections-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(
        ['id', 'time', 'type', 'label', 'jolt_ms2', 'score', 'threshold', 'speed_kmh', 'lat', 'lon', 'gps_acc_m', 'phone_position', 'sensitivity', 'source', 'mine', 'ride_id'],
        filtered.map((d) => [
          d.id,
          new Date(d.at).toISOString(),
          d.type,
          d.label ?? '',
          d.jolt,
          d.score,
          d.thr,
          d.speedKmh,
          d.lat?.toFixed(6) ?? '',
          d.lon?.toFixed(6) ?? '',
          d.gpsAccM ?? '',
          d.mount,
          d.sensitivity,
          d.source,
          d.mine,
          d.rideId,
        ]),
      ),
    )
    toast.success('Detections downloaded', { description: `${filtered.length} rows` })
  }

  const syncLine = !st.persistent
    ? 'This browser blocked the phone database: detections last only until the tab closes. Keep the server reachable.'
    : st.error
      ? `${st.pending ? `${st.pending} waiting to upload. ` : ''}Server not reachable: ${st.error}`
      : st.pending
        ? `${st.pending} waiting to upload`
        : st.lastSync
          ? `All saved${st.storage ? ` (server: ${st.storage === 'supabase' ? 'database' : 'file'})` : ''} · synced ${new Date(st.lastSync).toLocaleTimeString([], { timeStyle: 'short' })}`
          : 'Connecting…'

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Every detection"
        description="Each jolt the detector felt, from every rider, saved on the phone and on the server with a few seconds of its signal. Mark yours Real or False, then tune the detector on them."
        actions={
          <>
            <button type="button" className={btn.secondary} onClick={() => void detectionsStore.sync()} disabled={st.syncing}>
              <RefreshCw className={cn('size-4', st.syncing && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
              Sync now
            </button>
            <button type="button" className={btn.secondary} onClick={exportCsv} disabled={!filtered.length}>
              <Download className="size-4" aria-hidden="true" />
              CSV
            </button>
            <Link href="/tune" className={btn.primary}>
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              Tune detection
            </Link>
          </>
        }
      />

      <p role="status" className={cn('flex items-center gap-2 text-sm', st.error || !st.persistent ? 'text-caution' : 'text-muted-foreground')}>
        {st.error || !st.persistent ? <CloudOff className="size-4 shrink-0" aria-hidden="true" /> : <CloudUpload className="size-4 shrink-0" aria-hidden="true" />}
        {syncLine}
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Shown', filtered.length, ''],
          ['Real', counts.real, 'text-safe'],
          ['False', counts.false, 'text-danger'],
          ['Not marked', counts.none, ''],
        ].map(([k, v, c]) => (
          <div key={k as string} className="rounded-2xl border bg-card px-4 py-3 shadow-card">
            <p className="text-xs font-medium text-muted-foreground">{k}</p>
            <p className={cn('text-2xl font-semibold tabular-nums', c as string)}>{(v as number).toLocaleString()}</p>
          </div>
        ))}
      </div>

      <TapCheck items={st.items} />

      <Card className="flex flex-col gap-4 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Segmented<Who> label="Riders" value={who} onChange={setWho} options={[{ value: 'all', label: 'Everyone' }, { value: 'mine', label: 'Only mine' }]} />
          <Segmented<Period>
            label="When"
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'today', label: 'Today' },
              { value: '7d', label: '7 days' },
              { value: '30d', label: '30 days' },
              { value: 'all', label: 'All' },
            ]}
          />
          <Segmented<LabelFilter>
            label="Marked"
            value={label}
            onChange={setLabel}
            options={[
              { value: 'all', label: 'All' },
              { value: 'real', label: 'Real' },
              { value: 'false', label: 'False' },
              { value: 'none', label: 'Not yet' },
            ]}
          />
          <Segmented<MountFilter>
            label="Phone position"
            value={mount}
            onChange={setMount}
            options={[
              { value: 'all', label: 'All' },
              { value: 'handlebar', label: 'Bar' },
              { value: 'pocket', label: 'Pocket' },
              { value: 'bag', label: 'Bag' },
            ]}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-muted-foreground">Hazard type</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Hazard types to show">
            {HAZARD_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={types.has(t)}
                onClick={() => toggleType(t)}
                className={cn(
                  'flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors',
                  types.has(t) ? 'bg-card text-foreground' : 'bg-muted/50 text-muted-foreground line-through',
                )}
              >
                <span className={cn('size-3 rounded-full', DOT[t], !types.has(t) && 'opacity-40')} aria-hidden="true" />
                {HAZARD_META[t].label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-1 md:grid-cols-2">
          <ToggleRow label="Test mode detections" description="Shakes while Test mode was on. Usually no position." checked={showTest} onChange={setShowTest} />
          <ToggleRow label="Demo ride detections" description="Simulated sensors. Kept on this phone only." checked={showDemo} onChange={setShowDemo} />
        </div>
      </Card>

      {!st.loaded ? (
        <Skeleton className="h-[50vh] w-full rounded-2xl" />
      ) : !filtered.length ? (
        <EmptyState
          icon={History}
          title={st.items.length ? 'No detections match these filters' : 'No detections yet'}
          body={
            st.items.length
              ? hidden
                ? `${hidden} test or demo detections are hidden. Turn them on above.`
                : 'Try a longer period or more hazard types.'
              : 'Start a ride on the Ride tab. Every jolt the phone feels is saved here, even without signal.'
          }
          action={
            st.items.length ? undefined : (
              <Link href="/ride" className={btn.primary}>
                Go to Ride
              </Link>
            )
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="relative h-[55vh] min-h-80 overflow-hidden rounded-2xl border shadow-card lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)]">
            <DetectionsMap
              detections={filtered}
              selectedId={selectedId}
              onSelect={setSelectedId}
              fitKey={fitKey}
              me={loc.here ? { lat: loc.here.lat, lon: loc.here.lon } : null}
              centre={centre}
            />
            <button
              type="button"
              onClick={centreOnMe}
              aria-label="Show my location"
              className="absolute bottom-16 right-3 z-[500] flex size-11 items-center justify-center rounded-full border bg-card shadow-float transition-colors hover:bg-accent active:scale-95"
            >
              <LocateFixed className="size-5" aria-hidden="true" />
            </button>
            <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex flex-wrap gap-x-3 gap-y-1 rounded-xl border bg-popover/95 px-3 py-2 text-xs shadow-float">
              {HAZARD_TYPES.map((t) => (
                <span key={t} className="flex items-center gap-1.5">
                  <span className={cn('size-2.5 rounded-full', DOT[t])} aria-hidden="true" />
                  {HAZARD_META[t].label}
                </span>
              ))}
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full border-2 border-safe" aria-hidden="true" />
                Real
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full border-2 border-dashed border-danger" aria-hidden="true" />
                False
              </span>
            </div>
            {counts.placed < filtered.length && (
              <p className="absolute right-3 top-3 z-[500] rounded-xl border bg-popover/95 px-3 py-1.5 text-xs shadow-float">
                {`${filtered.length - counts.placed} without a position are in the list only`}
              </p>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            {selected && <Details d={selected} onClose={() => setSelectedId(null)} />}
            <ul className="flex flex-col gap-2" aria-label="Detections">
              {filtered.slice(0, shown).map((d) => (
                <li key={d.id}>
                  <div
                    className={cn(
                      'flex flex-col gap-3 rounded-2xl border bg-card p-3 transition-colors',
                      d.id === selectedId && 'border-primary ring-2 ring-primary/30',
                    )}
                  >
                    <button type="button" onClick={() => setSelectedId(d.id)} className="flex items-center gap-3 text-left">
                      <HazardBadge kind={d.type} size="sm" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          {HAZARD_META[d.type].label}
                          <SourceChip d={d} />
                          {!d.mine && <span className="text-xs font-medium text-muted-foreground">Other rider</span>}
                          {d.mine && !d.synced && d.source !== 'demo' && <span className="text-xs font-medium text-caution">Not uploaded yet</span>}
                        </span>
                        <span className="text-xs text-muted-foreground">{`${when(d.at)} · ${d.jolt.toFixed(1)} m/s² · ${d.speedKmh} km/h`}</span>
                      </span>
                    </button>
                    <LabelButtons d={d} size="sm" />
                  </div>
                </li>
              ))}
            </ul>
            {filtered.length > shown && (
              <button type="button" className={btn.secondary} onClick={() => setShown((n) => n + PAGE)}>
                {`Show more (${filtered.length - shown} left)`}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
