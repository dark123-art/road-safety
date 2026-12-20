'use client'

import { ClipboardPaste, FileUp, Loader2, Play, Route, TriangleAlert } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/components/providers/app-provider'
import { RiskStrip } from '@/components/rs/risk-strip'
import { Card, EmptyState, btn } from '@/components/rs/states'
import { TrackParseError, parseTrack, runAudit } from '@/lib/audit'
import { formatDistance } from '@/lib/geo'
import { SAMPLE_ROAD } from '@/lib/sample-road'
import type { OvertakeAssumptions, RoadPoint } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AssumptionsPanel } from './assumptions-panel'
import { StretchCard } from './stretch-card'

const SAMPLE_NAME = 'OMR sample road, Chennai'

export function RoadAudit() {
  const { audit, setAudit } = useApp()
  const [draft, setDraft] = useState<OvertakeAssumptions>(audit.assumptions)
  const [paste, setPaste] = useState('')
  const [showPaste, setShowPaste] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [highlight, setHighlight] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const dirty = JSON.stringify(draft) !== JSON.stringify(audit.assumptions)

  const run = (points: RoadPoint[], name: string) => {
    setBusy(true)
    setError(null)
    // Yield a frame so the busy state paints before the audit runs.
    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          const result = runAudit(points, draft, name)
          setAudit(result)
          toast.success(`Audited ${formatDistance(result.totalM)}`, {
            description: result.stretches.length ? `${result.stretches.length} risky stretches found` : 'No risky stretches found',
          })
        } catch (e) {
          setError(e instanceof Error ? e.message : 'The audit failed.')
        } finally {
          setBusy(false)
        }
      }, 30)
    })
  }

  const fromText = (text: string, fileName: string) => {
    try {
      const points = parseTrack(text, fileName)
      run(points, fileName || 'Pasted track')
    } catch (e) {
      setError(e instanceof TrackParseError ? e.message : 'Could not read that track.')
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      setError('That file is over 8 MB. Trim the track and try again.')
      return
    }
    fromText(await file.text(), file.name)
  }

  const rerun = () => run(audit.steps.map((s) => ({ lat: s.lat, lon: s.lon, sightM: audit.sightSource === 'data' ? s.sightM : undefined })), audit.name)

  const selectStretch = (id: string) => {
    setHighlight(id)
    document.getElementById(`stretch-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setTimeout(() => setHighlight(null), 1800)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            void onFile(e.dataTransfer.files[0])
          }}
          className={cn(
            'group relative flex min-h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-card p-6 text-center transition-colors focus-within:ring-2 focus-within:ring-ring',
            dragging ? 'border-primary bg-primary/8' : 'hover:border-muted-foreground/40',
          )}
        >
          <motion.span
            animate={dragging ? { y: -6, scale: 1.08 } : { y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 18 }}
            className="flex size-14 items-center justify-center rounded-2xl bg-primary/16 text-primary-ink"
          >
            <FileUp className="size-7" aria-hidden="true" />
          </motion.span>
          <span className="text-base font-semibold">{dragging ? 'Drop to audit' : 'Upload a road track'}</span>
          <span className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            GPX, GeoJSON or CSV with lat, lon. Add a sight column if you measured it.
          </span>
          <input
            ref={fileRef}
            type="file"
            accept=".gpx,.geojson,.json,.csv,.txt"
            className="sr-only"
            onChange={(e) => {
              void onFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>

        <Card className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} onClick={() => run(SAMPLE_ROAD, SAMPLE_NAME)} disabled={busy}>
              <Route className="size-4" aria-hidden="true" />
              Use sample road
            </button>
            <button type="button" className={btn.ghost} aria-expanded={showPaste} onClick={() => setShowPaste((s) => !s)}>
              <ClipboardPaste className="size-4" aria-hidden="true" />
              Paste instead
            </button>
          </div>
          <AnimatePresence initial={false}>
            {showPaste && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="flex flex-col gap-2 overflow-hidden"
              >
                <label htmlFor="track-paste" className="text-sm font-medium">
                  Track data
                </label>
                <textarea
                  id="track-paste"
                  value={paste}
                  onChange={(e) => setPaste(e.target.value)}
                  rows={5}
                  placeholder={'lat,lon\n12.9010,80.2279\n12.9032,80.2285'}
                  className="w-full resize-y rounded-xl border bg-background p-3 font-mono text-sm leading-relaxed outline-none focus:ring-2 focus:ring-ring"
                />
                <button type="button" className={btn.primary} onClick={() => fromText(paste, 'Pasted track')} disabled={!paste.trim() || busy}>
                  Audit pasted track
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          <p className="text-sm leading-relaxed text-muted-foreground">
            No sight data? The audit estimates it from how sharply the road bends.
          </p>
        </Card>
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/8 p-4"
          >
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
            <p className="text-sm leading-relaxed">{error}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <AssumptionsPanel value={draft} onChange={setDraft} dirty={dirty} />
      {dirty && (
        <motion.button
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          type="button"
          className={cn(btn.primary, 'self-start')}
          onClick={rerun}
          disabled={busy}
        >
          <Play className="size-4" aria-hidden="true" />
          Re-run audit with these assumptions
        </motion.button>
      )}

      <section aria-labelledby="audit-result" aria-busy={busy} className="relative flex flex-col gap-4">
        <AnimatePresence>
          {busy && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-background/70 backdrop-blur-sm"
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                Auditing the road
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        <Card className="flex flex-col gap-4 p-5" key={`${audit.name}-${audit.totalM}-${audit.stretches.length}`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 id="audit-result" className="text-base font-semibold">
                {audit.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                {formatDistance(audit.totalM)} · sight {audit.sightSource === 'data' ? 'from your data' : 'estimated from bends'}
              </p>
            </div>
            <p className="text-sm">
              <span className="text-2xl font-semibold tabular-nums">{audit.stretches.length}</span>{' '}
              <span className="text-muted-foreground">risky {audit.stretches.length === 1 ? 'stretch' : 'stretches'}</span>
            </p>
          </div>
          <RiskStrip steps={audit.steps} stretches={audit.stretches} totalM={audit.totalM} onSelectStretch={selectStretch} />
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <Legend className="bg-safe" label="Safe to pass" />
            <Legend className="bg-caution" label="Some risk" />
            <Legend className="bg-danger" label="High risk" />
          </div>
        </Card>

        {audit.stretches.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {audit.stretches.map((s, i) => (
              <StretchCard key={`${audit.name}-${s.id}`} stretch={s} index={i} highlighted={highlight === s.id} />
            ))}
          </div>
        ) : (
          <EmptyState icon={Route} title="No risky stretches" body="Every part of this road gives enough clear sight for a typical pass under these assumptions." />
        )}
      </section>
    </div>
  )
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('size-2.5 rounded-full', className)} aria-hidden="true" />
      {label}
    </span>
  )
}
