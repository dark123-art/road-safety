'use client'

import { Check, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { HazardBadge } from '@/components/rs/hazard-icon'
import { HAZARD_META } from '@/lib/hazard-meta'
import type { Detection, DetectionLabel } from '@/lib/types'
import { cn } from '@/lib/utils'

function LabelButtons({
  detection,
  onLabel,
  size,
}: {
  detection: Detection
  onLabel: (id: string, label: DetectionLabel) => void
  size: 'lg' | 'md'
}) {
  const name = HAZARD_META[detection.type].label.toLowerCase()
  const base = cn(
    'flex flex-1 items-center justify-center gap-2 rounded-xl border font-semibold transition-colors active:scale-[0.98]',
    size === 'lg' ? 'h-14 text-base' : 'h-12 text-sm',
  )
  return (
    <div className="flex gap-2" role="group" aria-label={`Was this ${name} real?`}>
      <button
        type="button"
        aria-pressed={detection.label === 'real'}
        onClick={() => onLabel(detection.id, detection.label === 'real' ? null : 'real')}
        className={cn(base, detection.label === 'real' ? 'border-safe bg-safe text-on-signal' : 'bg-card hover:bg-accent')}
      >
        <Check className="size-5" aria-hidden="true" />
        Real
      </button>
      <button
        type="button"
        aria-pressed={detection.label === 'false'}
        onClick={() => onLabel(detection.id, detection.label === 'false' ? null : 'false')}
        className={cn(base, detection.label === 'false' ? 'border-danger bg-danger text-on-signal' : 'bg-card hover:bg-accent')}
      >
        <X className="size-5" aria-hidden="true" />
        False
      </button>
    </div>
  )
}

function timeAgo(t: number) {
  return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function DetectionCard({ detection, onLabel }: { detection: Detection; onLabel: (id: string, label: DetectionLabel) => void }) {
  const meta = HAZARD_META[detection.type]
  return (
    <motion.article
      layout
      initial={{ y: 40, opacity: 0, scale: 0.98 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: -20, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
      className="relative overflow-hidden rounded-2xl border-2 border-primary/50 bg-card p-4 shadow-float"
      aria-label={`New detection: ${meta.label}`}
    >
      <motion.span
        className="pointer-events-none absolute inset-0 rounded-2xl ring-4 ring-primary"
        initial={{ opacity: 0.8 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 1.2 }}
        aria-hidden="true"
      />
      <div className="flex items-center gap-3">
        <HazardBadge kind={detection.type} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary-ink">
            {detection.test ? 'Test detection' : 'Just felt'}
          </span>
          <span className="text-2xl font-semibold tracking-tight">{meta.label}</span>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-muted px-3 py-2">
          <dt className="text-xs text-muted-foreground">Jolt</dt>
          <dd className="text-xl font-semibold">
            {detection.jolt.toFixed(1)} <span className="text-sm font-medium text-muted-foreground">m/s²</span>
          </dd>
        </div>
        <div className="rounded-xl bg-muted px-3 py-2">
          <dt className="text-xs text-muted-foreground">Speed</dt>
          <dd className="text-xl font-semibold">
            {detection.speedKmh} <span className="text-sm font-medium text-muted-foreground">km/h</span>
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-sm text-muted-foreground">Was it a real hazard?</p>
      <div className="mt-2">
        <LabelButtons detection={detection} onLabel={onLabel} size="lg" />
      </div>
    </motion.article>
  )
}

export function DetectionHistory({
  detections,
  onLabel,
}: {
  detections: Detection[]
  onLabel: (id: string, label: DetectionLabel) => void
}) {
  if (!detections.length) return null
  return (
    <section aria-labelledby="history-h" className="flex flex-col gap-3">
      <h2 id="history-h" className="text-sm font-semibold text-muted-foreground">
        {`Earlier this ride (${detections.length})`}
      </h2>
      <ul className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {detections.map((d) => (
            <motion.li
              key={d.id}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="flex flex-col gap-3 rounded-2xl border bg-card p-3 sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-3">
                <HazardBadge kind={d.type} size="sm" />
                <div className="flex min-w-0 flex-col">
                  <span className="text-sm font-semibold">
                    {HAZARD_META[d.type].label}
                    {d.test && <span className="ml-2 text-xs font-medium text-primary-ink">Test</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {`${d.jolt.toFixed(1)} m/s² · ${d.speedKmh} km/h · ${timeAgo(d.at)}`}
                  </span>
                </div>
              </div>
              <div className="sm:w-56">
                <LabelButtons detection={d} onLabel={onLabel} size="md" />
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  )
}
