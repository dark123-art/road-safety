'use client'

import { ArrowUpRight } from 'lucide-react'
import { motion } from 'motion/react'
import Link from 'next/link'
import { Chip, riskTone } from '@/components/rs/chips'
import { formatDistance } from '@/lib/geo'
import type { Stretch } from '@/lib/types'
import { cn } from '@/lib/utils'

export function StretchCard({ stretch, index, highlighted }: { stretch: Stretch; index: number; highlighted?: boolean }) {
  const pct = Math.round(stretch.meanSqueezePct)
  return (
    <motion.article
      id={`stretch-${stretch.id}`}
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 + index * 0.07, type: 'spring', stiffness: 260, damping: 26 }}
      className={cn(
        'flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-card transition-shadow',
        highlighted && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
      )}
    >
      <header className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-danger text-sm font-bold text-on-signal">
          {stretch.id}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-base font-semibold">{stretch.place}</h3>
          <p className="text-sm text-muted-foreground">{formatDistance(stretch.lengthM)} long</p>
        </div>
        <Chip tone={riskTone(pct)}>{pct}% squeeze</Chip>
      </header>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-muted px-3 py-2">
          <dt className="text-xs text-muted-foreground">Shortest sight</dt>
          <dd className="font-semibold tabular-nums">{Math.round(stretch.minSightM)} m</dd>
        </div>
        <div className="rounded-xl bg-muted px-3 py-2">
          <dt className="text-xs text-muted-foreground">Starts at</dt>
          <dd className="font-semibold tabular-nums">{formatDistance(stretch.startM)}</dd>
        </div>
      </dl>
      <p className="text-pretty text-sm leading-relaxed">
        <span className="font-semibold">Suggested fix: </span>
        {stretch.fix}
      </p>
      <Link
        href={`/map?stretch=${stretch.id}`}
        className="inline-flex h-11 items-center gap-1.5 self-start rounded-xl border px-4 text-sm font-semibold transition-colors hover:bg-accent"
      >
        Show on map
        <ArrowUpRight className="size-4" aria-hidden="true" />
      </Link>
    </motion.article>
  )
}
