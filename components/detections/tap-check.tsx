'use client'

import { ClipboardCheck, FileUp, Timer } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Segmented } from '@/components/rs/segmented'
import { Card, btn } from '@/components/rs/states'
import { detectionsStore, type DetectionSummary } from '@/lib/detections/store'
import { HAZARD_META } from '@/lib/hazard-meta'
import { estimateOffsetMs, inTapWindow, matchTaps, parseTapsCsv, type Tap } from '@/lib/taps'
import type { HazardType } from '@/lib/types'
import { cn } from '@/lib/utils'

const KIND: Record<Tap['kind'], string> = { pothole: 'Pothole', speed_breaker: 'Speed breaker', rough_patch: 'Rough road', hazard: 'Hazard' }
const time = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`)

/**
 * Loads the taps file from the second phone (Hazard marker) and matches it by time to this
 * phone's detections: matched = Real, unmatched detection = False, unmatched tap = missed.
 */
export function TapCheck({ items }: { items: DetectionSummary[] }) {
  const [taps, setTaps] = useState<Tap[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [tolS, setTolS] = useState<'1.5' | '3' | '5'>('1.5')
  const [autoClock, setAutoClock] = useState(true)
  const [saving, setSaving] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const mine = useMemo(() => items.filter((d) => d.mine && d.source === 'phone').sort((a, b) => a.at - b.at), [items])

  const result = useMemo(() => {
    if (!taps?.length) return null
    const near = inTapWindow(mine, taps, 0, 120_000)
    const offset = autoClock ? estimateOffsetMs(near, taps) : 0
    const judged = inTapWindow(mine, taps, offset)
    return { offset, judged, ...matchTaps(judged, taps, Number(tolS) * 1000, offset) }
  }, [taps, mine, tolS, autoClock])

  const load = async (file: File) => {
    const parsed = parseTapsCsv(await file.text())
    if (!parsed.length) {
      toast.error('No taps found in that file', { description: 'Choose the CSV made by Hazard marker > Send taps.' })
      return
    }
    setTaps(parsed)
    setFileName(file.name)
  }

  const saveMarks = async () => {
    if (!result) return
    setSaving(true)
    const real = new Set(result.hits.map((h) => h.detection.id))
    for (const d of result.judged) await detectionsStore.label(d.id, real.has(d.id) ? 'real' : 'false')
    setSaving(false)
    toast.success('Marks saved', { description: `${real.size} Real, ${result.judged.length - real.size} False. Tune detection can use them now.` })
  }

  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Timer className="mt-0.5 size-5 shrink-0 text-primary-ink" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold">Check with taps</h2>
            <p className="text-sm text-muted-foreground">
              A pillion taps each real hazard on a second phone with{' '}
              <Link href="/mark" className="font-medium text-foreground underline">
                Hazard marker
              </Link>
              . Load that file here to see what RoadSense caught, missed and got wrong.
            </p>
          </div>
        </div>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void load(f)
            e.target.value = ''
          }}
        />
        <button type="button" className={btn.secondary} onClick={() => input.current?.click()}>
          <FileUp className="size-4" aria-hidden="true" />
          {taps ? 'Choose another file' : 'Choose taps file'}
        </button>
      </div>

      {taps && result && (
        <>
          <p className="text-xs text-muted-foreground">
            {`${fileName}: ${taps.length} taps, ${time(taps[0].at)} to ${time(taps[taps.length - 1].at)}. ${result.judged.length} of your detections in that time.`}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <Segmented<'1.5' | '3' | '5'>
              label="Count as the same hazard within"
              value={tolS}
              onChange={setTolS}
              options={[
                { value: '1.5', label: '±1.5 s' },
                { value: '3', label: '±3 s' },
                { value: '5', label: '±5 s' },
              ]}
            />
            <Segmented<'auto' | 'off'>
              label={`Clock difference between phones${autoClock ? `: ${(result.offset / 1000).toFixed(1)} s` : ''}`}
              value={autoClock ? 'auto' : 'off'}
              onChange={(v) => setAutoClock(v === 'auto')}
              options={[
                { value: 'auto', label: 'Fix automatically' },
                { value: 'off', label: 'Clocks agree' },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Caught', `${result.hits.length} of ${taps.length}`, pct(result.caught), 'text-safe'],
              ['Missed', String(result.missed.length), 'tapped, not detected', 'text-caution'],
              ['False alarms', String(result.falseAlarms.length), `${pct(result.falseShare)} of detections`, 'text-danger'],
              ['Detections', String(result.judged.length), 'in the tapped stretch', ''],
            ].map(([k, v, sub, c]) => (
              <div key={k} className="rounded-2xl border bg-card px-4 py-3">
                <p className="text-xs font-medium text-muted-foreground">{k}</p>
                <p className={cn('text-2xl font-semibold tabular-nums', c)}>{v}</p>
                <p className="text-xs text-muted-foreground">{sub}</p>
              </div>
            ))}
          </div>

          {result.judged.length === 0 && (
            <p className="rounded-xl bg-caution/12 p-3 text-sm">
              None of this phone’s detections fall in the tapped time. Use the phone that rode, wait for History to finish loading, and check
              that both phones set their time automatically.
            </p>
          )}

          <details className="rounded-xl border p-3 text-sm">
            <summary className="cursor-pointer font-medium">See each one</summary>
            <ul className="mt-2 flex flex-col gap-1 tabular-nums">
              {[
                ...result.hits.map((h) => ({
                  at: h.detection.at,
                  text: `Caught: ${HAZARD_META[h.detection.type as HazardType].label} (tap: ${KIND[h.tap.kind]}, ${(h.diffMs / 1000).toFixed(1)} s apart)`,
                  c: 'text-safe',
                })),
                ...result.falseAlarms.map((d) => ({ at: d.at, text: `False alarm: ${HAZARD_META[d.type as HazardType].label}, jolt ${d.jolt.toFixed(1)}`, c: 'text-danger' })),
                ...result.missed.map((t) => ({ at: t.at - result.offset, text: `Missed: ${KIND[t.kind]}`, c: 'text-caution' })),
              ]
                .sort((a, b) => a.at - b.at)
                .map((r, i) => (
                  <li key={i} className={r.c}>
                    <span className="mr-2 font-mono text-muted-foreground">{time(r.at)}</span>
                    {r.text}
                  </li>
                ))}
            </ul>
          </details>

          <button type="button" className={cn(btn.primary, 'w-full sm:w-auto')} disabled={saving || !result.judged.length} onClick={() => void saveMarks()}>
            <ClipboardCheck className="size-4" aria-hidden="true" />
            {saving ? 'Saving…' : `Save as marks: ${result.hits.length} Real, ${result.falseAlarms.length} False`}
          </button>
          <p className="text-xs text-muted-foreground">
            This replaces any Real/False marks you made by hand on these detections. Then open Tune detection to try stricter or looser settings on them.
          </p>
        </>
      )}
    </Card>
  )
}
