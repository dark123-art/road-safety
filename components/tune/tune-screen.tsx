'use client'

import { ArrowRight, Check, ClipboardCopy, ClipboardPaste, FileUp, RotateCcw, Save, Trash2, Users } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { SignalChart } from '@/components/detections/signal-chart'
import { useDetections } from '@/components/providers/detections-sync'
import { Chip } from '@/components/rs/chips'
import { HazardBadge } from '@/components/rs/hazard-icon'
import { Segmented } from '@/components/rs/segmented'
import { SliderField } from '@/components/rs/slider-field'
import { Card, EmptyState, PageHeader, Skeleton, btn } from '@/components/rs/states'
import { unpackClip } from '@/lib/detections/clip'
import { localDb, type StoredRide } from '@/lib/detections/local-db'
import { detectionsStore } from '@/lib/detections/store'
import type { StoredDetection } from '@/lib/detections/types'
import { DEFAULT_SETTINGS, cloneSettings, normaliseSettings, type DetectorSettings, type Mount } from '@/lib/detector/engine'
import { precision, scoreClips, scoreRide, type ClipOutcome, type RideScore } from '@/lib/detector/evaluate'
import { parseRawRideCsv } from '@/lib/detector/raw-csv'
import { detectorSettings, useDetectorSettings } from '@/lib/detector/settings-store'
import { HAZARD_META } from '@/lib/hazard-meta'
import { cn } from '@/lib/utils'

type Field = { key: string; label: string; min: number; max: number; step: number; unit: string; hint: string }

const HANDLEBAR_FIELDS: Field[] = [
  { key: 'thr', label: 'Trigger level', min: 2, max: 12, step: 0.1, unit: '×', hint: 'How many times bigger than the usual road noise a jolt must be. Higher = fewer false alarms, more missed hazards.' },
  { key: 'hp', label: 'Filter', min: 0.8, max: 0.98, step: 0.01, unit: '', hint: 'Higher keeps slower movement (big dips), lower keeps only sharp hits.' },
  { key: 'win', label: 'Jolt length looked at', min: 0.4, max: 1.5, step: 0.05, unit: 's', hint: 'Time after the trigger used to decide the hazard type.' },
  { key: 'refractory', label: 'Gap between detections', min: 0.2, max: 3, step: 0.1, unit: 's', hint: 'Stops one hazard being counted twice.' },
]

const BODY_FIELDS: Field[] = [
  { key: 'thr', label: 'Trigger level', min: 1, max: 6, step: 0.1, unit: '×', hint: 'Jolt energy compared with the noise from riding. Higher = fewer false alarms.' },
  { key: 'abs', label: 'Smallest jolt', min: 0.3, max: 4, step: 0.05, unit: 'm/s²', hint: 'A jolt smaller than this never counts, however quiet the road.' },
  { key: 'raw', label: 'Smallest real shake', min: 0.01, max: 10, step: 0.25, unit: 'm/s²', hint: 'The phone must shake at least this hard. Real hazards shook a pocket phone 5 to 10 m/s²; leg movement less. Works without a gyroscope.' },
  { key: 'pk', label: 'Peak above noise', min: 1.5, max: 6, step: 0.1, unit: '×', hint: 'The single biggest reading must also stand out this much.' },
  { key: 'hp', label: 'Leg-movement filter', min: 1, max: 10, step: 0.5, unit: 'Hz', hint: 'Removes slower movement like pedalling or leg swing. Higher removes more.' },
  { key: 'gyro', label: 'Ignore when the phone turns faster than', min: 2, max: 20, step: 0.5, unit: 'rad/s', hint: 'A phone turning in the pocket is not a road hazard.' },
  { key: 'win', label: 'Jolt length looked at', min: 0.5, max: 1.5, step: 0.05, unit: 's', hint: 'Time after the trigger used to decide the hazard type.' },
  { key: 'refractory', label: 'Gap between detections', min: 0.2, max: 3, step: 0.1, unit: 's', hint: 'Stops one hazard being counted twice.' },
]

const CLASSIFY_FIELDS: Field[] = [
  { key: 'roughWidth', label: 'Rough patch: busy for at least', min: 0.2, max: 0.8, step: 0.01, unit: 's', hint: 'A jolt that stays big this long is a rough patch.' },
  { key: 'breakerWidth', label: 'Speed breaker: rise at least', min: 0.05, max: 0.3, step: 0.01, unit: 's', hint: 'A rise-first jolt this wide is a speed breaker; narrower is a bump.' },
]

const MOUNT_NAME: Record<Mount, string> = { handlebar: 'Handlebar', pocket: 'Pocket', bag: 'Bag' }

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

function Stat({ title, want, total, before, after, good }: { title: string; want: string; total: number; before: number; after: number; good: 'up' | 'down' | 'none' }) {
  const diff = after - before
  const better = good === 'up' ? diff > 0 : good === 'down' && diff < 0
  const worse = good === 'up' ? diff < 0 : good === 'down' && diff > 0
  return (
    <div className="flex flex-col gap-1 rounded-2xl border bg-card p-4 shadow-card">
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs text-muted-foreground">{want}</p>
      {total ? (
        <p className="mt-1 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tabular-nums">{after}</span>
          <span className="text-sm text-muted-foreground">{`of ${total} fire`}</span>
          {diff !== 0 && <span className={cn('ml-auto text-sm font-semibold', better && 'text-safe', worse && 'text-danger')}>{`${diff > 0 ? '+' : ''}${diff}`}</span>}
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">None yet</p>
      )}
    </div>
  )
}

function OutcomeRow({ o }: { o: ClipOutcome }) {
  const [open, setOpen] = useState(false)
  const d = o.d
  const what = !o.after.fired
    ? 'No longer detected'
    : !o.before.fired
      ? 'Now detected'
      : `${HAZARD_META[o.before.type ?? d.type].label} → ${HAZARD_META[o.after.type ?? d.type].label}`
  return (
    <li className="flex flex-col gap-2 rounded-2xl border bg-card p-3">
      <button type="button" onClick={() => setOpen((x) => !x)} aria-expanded={open} className="flex items-center gap-3 text-left">
        <HazardBadge kind={d.type} size="sm" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {what}
            {d.label === 'real' && <Chip tone="safe">Marked Real</Chip>}
            {d.label === 'false' && <Chip tone="danger">Marked False</Chip>}
          </span>
          <span className="text-xs text-muted-foreground">
            {`${new Date(d.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · score ${d.score.toFixed(1)} · ${d.jolt.toFixed(1)} m/s² · ${d.speedKmh} km/h`}
          </span>
        </span>
      </button>
      {open && d.clip && <SignalChart clip={unpackClip(d.clip)} />}
    </li>
  )
}

function RideRow({ ride, score, onDelete }: { ride: StoredRide; score: RideScore | null; onDelete: () => void }) {
  const mins = Math.max(1, Math.round((ride.t[ride.t.length - 1] ?? 0) / 60))
  return (
    <li className="flex flex-col gap-2 rounded-2xl border bg-card p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {new Date(ride.startedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
          {ride.source === 'demo' && <Chip tone="primary">Demo</Chip>}
        </span>
        <span className="text-xs text-muted-foreground">{`${MOUNT_NAME[ride.mount]} · ${mins} min · ${ride.t.length.toLocaleString()} readings`}</span>
      </div>
      {score ? (
        <span className="flex items-center gap-2 text-sm tabular-nums">
          <span>{score.before.length}</span>
          <ArrowRight className="size-4 text-muted-foreground" aria-label="with these settings" />
          <span className="font-semibold">{score.after.length}</span>
          <span className="text-xs text-muted-foreground">detections</span>
          {score.added.length > 0 && <Chip tone="caution">{`+${score.added.length} new`}</Chip>}
          {score.lost.length > 0 && <Chip tone="neutral">{`−${score.lost.length} gone`}</Chip>}
        </span>
      ) : (
        <Skeleton className="h-6 w-40" />
      )}
      <button type="button" onClick={onDelete} aria-label="Delete this recorded ride" className="flex size-10 items-center justify-center self-end rounded-xl text-muted-foreground hover:bg-accent sm:self-auto">
        <Trash2 className="size-4" aria-hidden="true" />
      </button>
    </li>
  )
}

export function TuneScreen() {
  const saved = useDetectorSettings()
  const st = useDetections()
  const [mount, setMount] = useState<Mount>('handlebar')
  const [draft, setDraft] = useState<DetectorSettings>(() => cloneSettings(saved))
  const [dets, setDets] = useState<StoredDetection[] | null>(null)
  const [everyone, setEveryone] = useState(false)
  const [loadingServer, setLoadingServer] = useState(false)
  const [rides, setRides] = useState<StoredRide[]>([])
  const [paste, setPaste] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // The saved settings load from the phone after the first render: start the sliders from them.
  useEffect(() => setDraft(cloneSettings(saved)), [saved])

  const changed = JSON.stringify(draft) !== JSON.stringify(saved)
  const atDefault = JSON.stringify(draft) === JSON.stringify(DEFAULT_SETTINGS)

  // Load clips: this phone's own, and other riders' if asked. Reload when new detections arrive.
  const clipCount = st.items.filter((d) => d.hasClip).length
  useEffect(() => {
    let live = true
    if (everyone) setLoadingServer(true)
    detectionsStore
      .withClips(everyone)
      .then((list) => live && setDets(list))
      .catch(() => {
        if (live) toast.error('Could not load other riders’ detections', { description: 'Showing this phone only.' })
        if (live) setEveryone(false)
      })
      .finally(() => live && setLoadingServer(false))
    return () => {
      live = false
    }
  }, [everyone, clipCount])

  useEffect(() => {
    void localDb.allRides().then((r) => setRides(r.sort((a, b) => b.startedAt - a.startedAt)))
  }, [])

  const debounced = useDebounced(draft, 250)
  const forMount = useMemo(() => (dets ?? []).filter((d) => d.mount === mount), [dets, mount])
  const score = useMemo(() => scoreClips(forMount, saved, debounced), [forMount, saved, debounced])
  const ridesForMount = rides.filter((r) => r.mount === mount)
  const [rideScores, setRideScores] = useState<Record<string, RideScore>>({})
  useEffect(() => {
    // Whole rides can be long: score them one at a time so the page stays responsive.
    let live = true
    setRideScores({})
    const queue = [...ridesForMount]
    const next = () => {
      const r = queue.shift()
      if (!r || !live) return
      const s = scoreRide(r, r.mount, r.sensitivity, saved, debounced)
      setRideScores((prev) => ({ ...prev, [r.id]: s }))
      setTimeout(next, 0)
    }
    setTimeout(next, 0)
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rides, mount, saved, debounced])

  const changes = score.outcomes.filter((o) => o.before.fired !== o.after.fired || (o.before.fired && o.after.fired && o.before.type !== o.after.type))
  const precBefore = precision(score.real.before, score.false.before)
  const precAfter = precision(score.real.after, score.false.after)

  const group = mount === 'handlebar' ? draft.handlebar : draft[mount]
  const fields = mount === 'handlebar' ? HANDLEBAR_FIELDS : BODY_FIELDS
  const setField = (key: string, v: number) =>
    setDraft((prev) => {
      const next = cloneSettings(prev)
      ;(next[mount] as unknown as Record<string, number>)[key] = v
      return next
    })
  const setClassify = (key: string, v: number) =>
    setDraft((prev) => {
      const next = cloneSettings(prev)
      ;(next.classify as unknown as Record<string, number>)[key] = v
      return next
    })

  const save = () => {
    detectorSettings.set(draft)
    toast.success('Settings saved on this phone', { description: 'The detector uses them straight away, also during a ride.' })
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(draft, null, 2))
      toast.success('Settings copied', { description: 'Paste them on another phone, or into DEFAULT_SETTINGS in lib/detector/engine.ts.' })
    } catch {
      setPaste(JSON.stringify(draft, null, 2))
    }
  }
  const applyPaste = () => {
    try {
      setDraft(normaliseSettings(JSON.parse(paste ?? '')))
      setPaste(null)
      toast.success('Settings loaded', { description: 'Check the results, then tap Save.' })
    } catch {
      toast.error('That is not valid settings text')
    }
  }
  const importCsv = async (file: File) => {
    const parsed = parseRawRideCsv(await file.text())
    if ('error' in parsed) {
      toast.error('Could not read the file', { description: parsed.error })
      return
    }
    const m = (/roadsense_(handlebar|pocket|bag)_/.exec(file.name)?.[1] as Mount | undefined) ?? mount
    const ride: StoredRide = {
      id: `import-${Date.now().toString(36)}`,
      startedAt: file.lastModified || Date.now(),
      endedAt: Date.now(),
      mount: m,
      sensitivity: 'normal',
      source: 'phone',
      ...parsed,
      detections: 0,
    }
    await localDb.putRide(ride)
    setRides((r) => [ride, ...r])
    setMount(m)
    toast.success('Ride imported', { description: `${parsed.t.length.toLocaleString()} readings, ${MOUNT_NAME[m].toLowerCase()} position.` })
  }
  const deleteRide = async (id: string) => {
    await localDb.deleteRide(id)
    setRides((r) => r.filter((x) => x.id !== id))
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tune detection"
        description="Move the sliders and see straight away what these settings would have done on the detections you saved and the rides you recorded. Mark detections Real or False first: that is what tells good settings from bad."
        actions={
          <>
            <button type="button" className={btn.secondary} onClick={copy}>
              <ClipboardCopy className="size-4" aria-hidden="true" />
              Copy
            </button>
            <button type="button" className={btn.secondary} onClick={() => setPaste('')}>
              <ClipboardPaste className="size-4" aria-hidden="true" />
              Paste
            </button>
          </>
        }
      />

      {paste !== null && (
        <Card className="flex flex-col gap-3 p-4">
          <label htmlFor="paste-settings" className="text-sm font-semibold">
            Settings text
          </label>
          <textarea id="paste-settings" value={paste} onChange={(e) => setPaste(e.target.value)} rows={8} className="w-full rounded-xl border bg-background p-3 font-mono text-xs" />
          <div className="flex gap-2">
            <button type="button" className={btn.primary} onClick={applyPaste}>
              Load these settings
            </button>
            <button type="button" className={btn.ghost} onClick={() => setPaste(null)}>
              Close
            </button>
          </div>
        </Card>
      )}

      <Segmented<Mount>
        label="Tune the settings for"
        value={mount}
        onChange={setMount}
        size="lg"
        options={[
          { value: 'handlebar', label: 'Handlebar' },
          { value: 'pocket', label: 'Pocket' },
          { value: 'bag', label: 'Bag' },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-5 p-4">
            <h2 className="text-sm font-semibold text-muted-foreground">{`When to detect (${MOUNT_NAME[mount].toLowerCase()})`}</h2>
            {fields.map((f) => (
              <SliderField
                key={`${mount}-${f.key}`}
                label={f.label}
                value={(group as unknown as Record<string, number>)[f.key]}
                min={f.min}
                max={f.max}
                step={f.step}
                unit={f.unit}
                hint={f.hint}
                onChange={(v) => setField(f.key, v)}
              />
            ))}
          </Card>
          <Card className="flex flex-col gap-5 p-4">
            <h2 className="text-sm font-semibold text-muted-foreground">Hazard type (all positions)</h2>
            {CLASSIFY_FIELDS.map((f) => (
              <SliderField
                key={f.key}
                label={f.label}
                value={(draft.classify as unknown as Record<string, number>)[f.key]}
                min={f.min}
                max={f.max}
                step={f.step}
                unit={f.unit}
                hint={f.hint}
                onChange={(v) => setClassify(f.key, v)}
              />
            ))}
            <SliderField
              label="Only detect above"
              value={draft.minSpeedKmh}
              min={0}
              max={30}
              step={1}
              unit="km/h"
              hint="Below this speed the phone moves too much in the hand to tell road from rider."
              onChange={(v) => setDraft((p) => ({ ...cloneSettings(p), minSpeedKmh: v }))}
            />
          </Card>
          <div className="sticky bottom-[calc(4.75rem+var(--sab))] z-20 flex flex-col gap-2 rounded-2xl border bg-card/95 p-3 shadow-float backdrop-blur-lg lg:static lg:order-first lg:shadow-card">
            <p className="text-sm text-muted-foreground" role="status">
              {changed ? 'Not saved yet. The results show these slider values.' : detectorSettings.isDefault() ? 'Using the default settings.' : 'Using your saved settings.'}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className={cn(btn.primary, 'col-span-2')} onClick={save} disabled={!changed}>
                {changed ? <Save className="size-4" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                {changed ? 'Save on this phone' : 'Saved'}
              </button>
              <button type="button" className={btn.secondary} onClick={() => setDraft(cloneSettings(DEFAULT_SETTINGS))} disabled={atDefault} title="Back to the tested default settings">
                <RotateCcw className="size-4" aria-hidden="true" />
                Defaults
              </button>
            </div>
            {changed && (
              <button type="button" className={btn.ghost} onClick={() => setDraft(cloneSettings(saved))}>
                Undo changes
              </button>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex flex-col gap-3" aria-labelledby="t-saved">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="t-saved" className="text-lg font-semibold">
                  Saved detections
                </h2>
                <p className="text-sm text-muted-foreground">
                  {dets === null
                    ? 'Loading…'
                    : `${forMount.length} with a signal clip, ${MOUNT_NAME[mount].toLowerCase()} position${everyone ? ', all riders' : ', this phone'}.`}
                </p>
              </div>
              <button type="button" className={btn.secondary} onClick={() => setEveryone((e) => !e)} disabled={loadingServer} aria-pressed={everyone}>
                <Users className="size-4" aria-hidden="true" />
                {loadingServer ? 'Loading…' : everyone ? 'Only this phone' : 'Include all riders'}
              </button>
            </div>

            {dets === null ? (
              <Skeleton className="h-32 w-full rounded-2xl" />
            ) : !forMount.length ? (
              <EmptyState
                icon={Save}
                title={`No ${MOUNT_NAME[mount].toLowerCase()} detections to test on yet`}
                body="Ride with the phone in this position (or turn on Demo ride). Each detection is saved with 7.5 seconds of signal, so it can be replayed here."
                action={
                  <Link href="/ride" className={btn.primary}>
                    Go to Ride
                  </Link>
                }
              />
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Stat title="Marked Real" want="Want: all of them fire" total={score.real.total} before={score.real.before} after={score.real.after} good="up" />
                  <Stat title="Marked False" want="Want: none of them fire" total={score.false.total} before={score.false.before} after={score.false.after} good="down" />
                  <Stat title="Not marked" want="Mark them for a fair test" total={score.unmarked.total} before={score.unmarked.before} after={score.unmarked.after} good="none" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {precBefore === null
                    ? 'Mark some detections Real or False on the Detections tab to see the precision.'
                    : `Precision (marked detections that are real): ${precBefore}% with the saved settings, ${precAfter ?? '–'}% with these. ${score.typeChanged ? `${score.typeChanged} change hazard type.` : ''}`}
                </p>
                <p className="rounded-xl bg-muted p-3 text-xs leading-relaxed text-muted-foreground">
                  Clips only exist where the detector already fired, so they show what stricter settings remove but not what looser settings would add. For that, record whole rides (Ride tab, “Record raw sensor data”) and look below. A short clip cannot rebuild the long-term noise level exactly, so a few borderline detections can flip.
                </p>
                {changes.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold">{`What changes (${changes.length})`}</h3>
                    <ul className="flex flex-col gap-2">
                      {changes.slice(0, 50).map((o) => (
                        <OutcomeRow key={o.d.id} o={o} />
                      ))}
                    </ul>
                  </div>
                ) : (
                  changed && <p className="text-sm font-medium">No saved detection changes with these settings.</p>
                )}
              </>
            )}
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="t-rides">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="t-rides" className="text-lg font-semibold">
                  Recorded rides
                </h2>
                <p className="text-sm text-muted-foreground">Whole rides replayed: saved settings → these settings.</p>
              </div>
              <button type="button" className={btn.secondary} onClick={() => fileRef.current?.click()}>
                <FileUp className="size-4" aria-hidden="true" />
                Import ride CSV
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void importCsv(f)
                  e.target.value = ''
                }}
              />
            </div>
            {ridesForMount.length ? (
              <ul className="flex flex-col gap-2">
                {ridesForMount.map((r) => (
                  <RideRow key={r.id} ride={r} score={rideScores[r.id] ?? null} onDelete={() => void deleteRide(r.id)} />
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
                {`No recorded ${MOUNT_NAME[mount].toLowerCase()} rides on this phone. Turn on “Record raw sensor data” before a ride, or import a ride CSV (from this app or the first RoadSense app).`}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
