'use client'

import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Segmented } from '@/components/rs/segmented'
import { Card, PageHeader, Skeleton, btn } from '@/components/rs/states'
import { SAFE_SPEED_KMH } from '@/lib/config'
import { speakWarning } from '@/lib/voice'
import { VOICE_LABEL, type VoiceLang, type WarnKind } from '@/lib/voice-text'
import { cn } from '@/lib/utils'
import { PHONE_COLORS, metres, positionAt, type ReplayData } from './replay-data'

const ReplayMap = dynamic(() => import('./replay-map').then((m) => m.ReplayMap), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
})

const NAME: Record<WarnKind, string> = { pothole: 'Pothole', speed_breaker: 'Speed breaker', rough_patch: 'Rough road', bump: 'Bump' }
/** Warn when the bike comes this close to a hazard found on the earlier ride. */
const WARN_M = 70
const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })

interface FeedItem {
  t: number
  text: string
  tone: 'safe' | 'caution' | 'danger' | 'info'
}

/**
 * Replays a real three-phone ride: the bike moves along the real road, each phone's detections appear when
 * they happened, the pillion's taps are scored live, and hazards found on the earlier ride trigger the same
 * speed-aware voice warning a rider would hear.
 */
export function ReplayScreen() {
  const [data, setData] = useState<ReplayData | null>(null)
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<'2' | '4' | '10'>('4')
  const [voice, setVoice] = useState(true)
  const [lang, setLang] = useState<VoiceLang>('en')
  const [warning, setWarning] = useState<{ key: number; text: string; until: number } | null>(null)
  const [feed, setFeed] = useState<FeedItem[]>([])

  const nowRef = useRef(0)
  const lastWarnRef = useRef(new Map<number, number>())
  const lastDistRef = useRef(new Map<number, number>())
  const seenRef = useRef({ taps: 0 })
  const voiceRef = useRef({ voice, lang })
  voiceRef.current = { voice, lang }

  useEffect(() => {
    fetch('/replay/ride-2026-12-20.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setData)
      .catch(() => setFailed(true))
  }, [])

  const reset = useCallback(() => {
    nowRef.current = 0
    lastWarnRef.current.clear()
    lastDistRef.current.clear()
    seenRef.current = { taps: 0 }
    setNow(0)
    setFeed([])
    setWarning(null)
  }, [])

  // Advance replay time; checks for warnings and newly scored taps each frame.
  useEffect(() => {
    if (!playing || !data) return
    let raf = 0
    let prev = performance.now()
    let lastPaint = 0
    const tick = (ts: number) => {
      const dt = (ts - prev) * Number(speed)
      prev = ts
      const t = Math.min(data.durationMs, nowRef.current + dt)
      nowRef.current = t
      const pos = positionAt(data, t)
      const add: FeedItem[] = []

      // Speed-aware warning before hazards found on the earlier ride.
      if (pos) {
        data.known.forEach(([lat, lon, kind], i) => {
          const d = metres(pos, { lat, lon })
          const before = lastDistRef.current.get(i)
          lastDistRef.current.set(i, d)
          const lastWarn = lastWarnRef.current.get(i) ?? -1e9
          if (d < WARN_M && before !== undefined && d < before && t - lastWarn > 45000) {
            lastWarnRef.current.set(i, t)
            const safe = SAFE_SPEED_KMH[kind]
            const urgent = pos.kmh > safe + 5
            const w = { kind, distanceM: d, safeKmh: safe, speedKmh: pos.kmh, urgent }
            setWarning({ key: i, text: urgent ? `${NAME[kind]} in ${Math.round(d / 10) * 10} m: slow from ${Math.round(pos.kmh)} to ${safe} km/h` : `${NAME[kind]} in ${Math.round(d / 10) * 10} m: keep under ${safe} km/h`, until: t + 4000 * Number(speed) / 2 })
            add.push({ t, text: urgent ? `Warned: ${NAME[kind]} ahead, slow to ${safe} km/h (rider at ${Math.round(pos.kmh)})` : `Warned: ${NAME[kind]} ahead, keep under ${safe} km/h`, tone: 'danger' })
            const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
            if (voiceRef.current.voice && !synth?.speaking) void speakWarning(w, voiceRef.current.lang).catch(() => {})
          }
        })
      }

      // Score each tap 1.5 s after it, once the phones have had their chance.
      while (seenRef.current.taps < data.taps.length && data.taps[seenRef.current.taps][0] + 1500 <= t) {
        const [, kind, n] = data.taps[seenRef.current.taps++]
        add.push(
          n > 0
            ? { t, text: `Pillion tapped ${NAME[kind].toLowerCase()}: felt by ${n} of 3 phones`, tone: 'safe' }
            : { t, text: `Pillion tapped ${NAME[kind].toLowerCase()}: no phone felt it`, tone: 'caution' },
        )
      }
      if (add.length) setFeed((f) => [...add.reverse(), ...f].slice(0, 6))
      if (ts - lastPaint > 80 || t >= data.durationMs) {
        lastPaint = ts
        setNow(t)
      }
      if (t >= data.durationMs) {
        setPlaying(false)
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, data, speed])

  const score = useMemo(() => {
    if (!data) return null
    const taps = data.taps.filter((x) => x[0] + 1500 <= now)
    const caught = taps.filter((x) => x[2] > 0).length
    const alerts = data.alerts.filter((a) => a[0] <= now)
    const multi = alerts.filter((a) => a[1] >= 2)
    const multiReal = multi.filter((a) => a[2]).length
    const perPhone = data.phones.map((_, i) => data.detections.filter((d) => d[1] === i && d[0] <= now).length)
    return { taps: taps.length, caught, multi: multi.length, multiReal, perPhone }
  }, [data, now])

  const pos = data ? positionAt(data, now) : null
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')
  const showWarning = warning && now <= warning.until

  if (failed)
    return (
      <Card className="p-6 text-sm">
        The ride could not be loaded. Check your connection and{' '}
        <button type="button" className="underline" onClick={() => location.reload()}>
          try again
        </button>
        .
      </Card>
    )

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <PageHeader
        title="Real ride replay"
        description="A real test ride on 20 December 2026, 6:44 pm: three phones in pockets, and the pillion tapping each real hazard on a fourth. Press play to watch what the phones felt, and the warnings a rider gets before hazards found on an earlier ride on the same road."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="relative isolate h-[52vh] min-h-80 overflow-hidden rounded-2xl border">
            {data ? <ReplayMap data={data} now={now} bike={pos} warnedKey={showWarning ? warning.key : -1} /> : <Skeleton className="size-full" />}
            {showWarning && (
              <div role="status" className="absolute inset-x-3 top-3 z-[500] rounded-2xl bg-danger px-4 py-3 text-white shadow-lg">
                <p className="text-xs font-semibold uppercase tracking-wide opacity-90">Warning the rider hears</p>
                <p className="text-lg font-bold leading-snug">{warning.text}</p>
              </div>
            )}
            {pos && (
              <div className="absolute bottom-3 left-3 z-[500] rounded-xl bg-background/90 px-3 py-2 text-sm font-semibold tabular-nums shadow">
                {`${Math.round(pos.kmh)} km/h · ${data ? clock(data.startClock + now) : ''}`}
              </div>
            )}
          </div>

          <Card className="flex flex-col gap-3 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                disabled={!data}
                onClick={() => {
                  if (data && nowRef.current >= data.durationMs) reset()
                  setPlaying((p) => !p)
                }}
                className={cn(btn.primary, 'h-12 w-28 shrink-0')}
              >
                {playing ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5" fill="currentColor" aria-hidden="true" />}
                {playing ? 'Pause' : now > 0 ? 'Resume' : 'Play'}
              </button>
              <input
                type="range"
                aria-label="Replay position"
                min={0}
                max={data?.durationMs ?? 1}
                step={500}
                value={now}
                onChange={(e) => {
                  const t = Number(e.target.value)
                  nowRef.current = t
                  seenRef.current.taps = data ? data.taps.filter((x) => x[0] + 1500 <= t).length : 0
                  lastDistRef.current.clear()
                  setNow(t)
                }}
                className="h-2 min-w-0 flex-1 accent-[var(--primary)]"
              />
              <span className="shrink-0 text-right text-sm tabular-nums text-muted-foreground">{`${fmt(now)} / ${fmt(data?.durationMs ?? 0)}`}</span>
              <button type="button" onClick={reset} className={cn(btn.ghost, 'size-11 p-0')} aria-label="Start again">
                <RotateCcw className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <Segmented<'2' | '4' | '10'>
                label="Speed"
                value={speed}
                onChange={setSpeed}
                options={[
                  { value: '2', label: '×2' },
                  { value: '4', label: '×4' },
                  { value: '10', label: '×10' },
                ]}
              />
              <Segmented<VoiceLang>
                label="Warning language"
                value={lang}
                onChange={setLang}
                options={(['en', 'ta', 'hi'] as const).map((l) => ({ value: l, label: VOICE_LABEL[l] }))}
              />
              <button type="button" onClick={() => setVoice((v) => !v)} className={cn(btn.secondary, 'h-10')} aria-pressed={voice}>
                {voice ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
                {voice ? 'Voice on' : 'Voice off'}
              </button>
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <Card className="grid grid-cols-2 gap-3 p-4">
            <div className="col-span-2">
              <p className="text-xs font-medium text-muted-foreground">Hazards the pillion tapped, felt by at least one phone</p>
              <p className="text-3xl font-bold tabular-nums text-safe">{score ? `${score.caught} of ${score.taps}` : '–'}</p>
              <p className="text-sm text-muted-foreground">{score ? pct(score.caught, score.taps) : ''}</p>
            </div>
            <div className="col-span-2">
              <p className="text-xs font-medium text-muted-foreground">Jolts felt by 2 or 3 phones at once that the pillion tapped</p>
              <p className="text-2xl font-bold tabular-nums">{score ? `${score.multiReal} of ${score.multi}` : '–'}</p>
              <p className="text-sm text-muted-foreground">{score ? pct(score.multiReal, score.multi) : ''}</p>
            </div>
            {data?.phones.map((name, i) => (
              <div key={name} className="flex items-center gap-2 text-sm">
                <span className="size-3 rounded-full" style={{ background: PHONE_COLORS[i] }} aria-hidden="true" />
                {`${name}: ${score?.perPhone[i] ?? 0}`}
              </div>
            ))}
            <div className="flex items-center gap-2 text-sm">
              <span className="size-3 rounded-full border-2 border-danger" aria-hidden="true" />
              Earlier hazards
            </div>
          </Card>

          <Card className="flex flex-col gap-2 p-4">
            <p className="text-sm font-semibold">What is happening</p>
            {feed.length ? (
              <ul className="flex flex-col gap-1.5 text-sm" aria-live="polite">
                {feed.map((f, i) => (
                  <li
                    key={`${f.t}-${i}`}
                    className={cn(
                      f.tone === 'safe' && 'text-safe',
                      f.tone === 'caution' && 'text-caution',
                      f.tone === 'danger' && 'font-semibold text-danger',
                    )}
                  >
                    <span className="mr-2 font-mono text-xs text-muted-foreground">{fmt(f.t)}</span>
                    {f.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Press Play. Turn the sound up to hear the warnings.</p>
            )}
          </Card>
        </div>
      </div>

      <Card className="flex flex-col gap-2 p-4 text-sm leading-relaxed text-muted-foreground">
        <p className="font-semibold text-foreground">How to read this</p>
        <p>
          The bike follows the real GPS track. Each coloured dot is a jolt one phone felt, at the moment it felt it. A tapped hazard counts as felt
          if any phone detected a jolt within 1.5 seconds of the tap. Random taps would match only about 30% at that window.
        </p>
        <p>
          The red circles are hazards found on the 6:01 pm ride on the same road. The warnings show what RoadSense tells a rider approaching them, at
          the rider’s real speed from this ride. That is how one rider’s jolt protects the next rider.
        </p>
        <p>
          Collected with the{' '}
          <Link href="/mark" className="underline">
            Hazard marker
          </Link>{' '}
          and scored with History &gt; Check with taps.
        </p>
      </Card>
    </div>
  )
}
