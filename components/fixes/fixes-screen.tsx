'use client'

import { ArrowUpRight, ClipboardList, Download, Moon, Sun } from 'lucide-react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/components/providers/app-provider'
import { RatingChip } from '@/components/rs/chips'
import { HazardBadge } from '@/components/rs/hazard-icon'
import { Segmented } from '@/components/rs/segmented'
import { EmptyState, ErrorState, ListSkeleton, PageHeader, btn } from '@/components/rs/states'
import { useHazards } from '@/hooks/use-hazards'
import { downloadText, toCsv } from '@/lib/csv'
import { type FixItem, buildFixList } from '@/lib/priority'
import type { Rating } from '@/lib/types'
import { cn } from '@/lib/utils'

type KindFilter = 'all' | 'surface' | 'overtake'
type RatingFilter = 'all' | Rating

export function FixesScreen() {
  const { audit } = useApp()
  const { hazards, error, isLoading, mutate } = useHazards()
  const [night, setNight] = useState(false)
  const [kind, setKind] = useState<KindFilter>('all')
  const [rating, setRating] = useState<RatingFilter>('all')

  const all = useMemo(() => buildFixList(hazards, audit.stretches, night), [hazards, audit.stretches, night])
  const items = all.filter(
    (i) => (kind === 'all' || (kind === 'overtake' ? i.kind === 'overtake' : i.kind !== 'overtake')) && (rating === 'all' || i.rating === rating),
  )

  const exportCsv = () => {
    const csv = toCsv(
      ['Rank', 'Rating', 'Score', 'Issue', 'Place', 'Latitude', 'Longitude', 'Suggested fix', 'Details'],
      all.map((i) => [i.rank, i.rating, Math.round(i.score), i.title, i.place, i.lat.toFixed(6), i.lon.toFixed(6), i.fix, i.numbers.map((n) => `${n.label}: ${n.value}`).join('; ')]),
    )
    downloadText(`road-sense-fix-list${night ? '-night' : ''}.csv`, csv)
    toast.success('Fix list downloaded', { description: `${all.length} items` })
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="What to fix first"
        description="Every confirmed hazard and risky overtaking stretch, ranked by how badly and how often it hurts riders."
        actions={
          <button type="button" className={btn.secondary} onClick={exportCsv} disabled={!all.length}>
            <Download className="size-4" aria-hidden="true" />
            Download CSV
          </button>
        }
      />

      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <Segmented
          label="Show"
          value={kind}
          onChange={setKind}
          className="md:w-80"
          options={[
            { value: 'all', label: 'All' },
            { value: 'surface', label: 'Surface' },
            { value: 'overtake', label: 'Overtake' },
          ]}
        />
        <Segmented
          label="Rating"
          value={rating}
          onChange={setRating}
          className="md:w-96"
          options={[
            { value: 'all', label: 'All' },
            { value: 'high', label: 'High' },
            { value: 'medium', label: 'Medium' },
            { value: 'low', label: 'Low' },
          ]}
        />
        <button
          type="button"
          aria-pressed={night}
          onClick={() => setNight((n) => !n)}
          className={cn(btn.secondary, 'md:ml-auto', night && 'border-transparent bg-foreground text-background hover:bg-foreground')}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={String(night)} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
              {night ? <Moon className="size-4" aria-hidden="true" /> : <Sun className="size-4" aria-hidden="true" />}
            </motion.span>
          </AnimatePresence>
          {night ? 'Night ranking' : 'Day ranking'}
        </button>
      </div>
      {night && <p className="-mt-3 text-sm text-muted-foreground">Hazards riders hit at night count 1.3 times as much, because they are harder to see.</p>}

      {error ? (
        <ErrorState message={error.message} onRetry={() => void mutate()} />
      ) : isLoading && !hazards.length ? (
        <ListSkeleton rows={6} />
      ) : items.length ? (
        <LayoutGroup>
          <ol className="flex flex-col gap-3" aria-label="Ranked fix list">
            <AnimatePresence initial={false}>
              {items.map((item, i) => (
                <FixRow key={item.id} item={item} index={i} />
              ))}
            </AnimatePresence>
          </ol>
        </LayoutGroup>
      ) : (
        <EmptyState icon={ClipboardList} title="Nothing matches" body="No items match these filters. Try showing all ratings." />
      )}
    </div>
  )
}

function FixRow({ item, index }: { item: FixItem; index: number }) {
  const href = item.kind === 'overtake' ? `/map?stretch=${item.stretch?.id}` : `/map?hazard=${item.hazard?.id}`
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0, transition: { delay: Math.min(index, 10) * 0.04, type: 'spring', stiffness: 300, damping: 30 } }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
      className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-card md:flex-row md:items-center md:gap-5 md:p-5"
    >
      <div className="flex items-start gap-3 md:w-[38%] md:shrink-0">
        <motion.span layout="position" className="w-8 shrink-0 pt-2 text-right text-lg font-semibold tabular-nums text-muted-foreground">
          {item.rank}
        </motion.span>
        <HazardBadge kind={item.kind} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold">{item.title}</h3>
            <RatingChip rating={item.rating} />
          </div>
          <p className="truncate text-sm text-muted-foreground">{item.place}</p>
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm md:flex-1">
        {item.numbers.map((n) => (
          <div key={n.label} className="flex flex-col">
            <dt className="text-xs text-muted-foreground">{n.label}</dt>
            <dd className="font-semibold tabular-nums">{n.value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center gap-3 md:w-[30%] md:shrink-0">
        <p className="flex-1 text-pretty text-sm leading-relaxed">{item.fix}</p>
        <Link href={href} aria-label={`Show ${item.title} on the map`} className="flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors hover:bg-accent">
          <ArrowUpRight className="size-5" aria-hidden="true" />
        </Link>
      </div>
    </motion.li>
  )
}
