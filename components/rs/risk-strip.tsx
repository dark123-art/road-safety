'use client'

import { motion } from 'motion/react'
import { useMemo } from 'react'
import { formatDistance } from '@/lib/geo'
import { riskColor, stripBins } from '@/lib/risk'
import type { AuditStep, Stretch } from '@/lib/types'
import { cn } from '@/lib/utils'

interface RiskStripProps {
  steps: AuditStep[]
  stretches: Stretch[]
  totalM: number
  bins?: number
  onSelectStretch?: (id: string) => void
  className?: string
}

/** The whole road as one bar, coloured green to red, with the worst stretches flagged above it. */
export function RiskStrip({ steps, stretches, totalM, bins = 180, onSelectStretch, className }: RiskStripProps) {
  const data = useMemo(() => stripBins(steps, bins), [steps, bins])
  const top = stretches.slice(0, 3)
  const highShare = steps.length ? Math.round((steps.filter((s) => s.squeezePct >= 50).length / steps.length) * 100) : 0

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="relative h-7">
        {top.map((s, i) => {
          const left = totalM ? ((s.startM + s.endM) / 2 / totalM) * 100 : 0
          return (
            <motion.button
              key={s.id}
              type="button"
              onClick={() => onSelectStretch?.(s.id)}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + i * 0.08 }}
              className="absolute top-0 flex h-6 -translate-x-1/2 items-center rounded-full bg-danger px-2 text-xs font-bold text-on-signal shadow-float"
              style={{ left: `${left}%` }}
              aria-label={`Stretch ${s.id}, ${Math.round(s.meanSqueezePct)} percent squeeze chance`}
            >
              {s.id}
            </motion.button>
          )
        })}
      </div>
      <motion.div
        role="img"
        aria-label={`Risk along the road: ${highShare} percent of the road is high squeeze risk.`}
        className="flex h-4 w-full origin-left overflow-hidden rounded-full bg-muted"
        initial={{ clipPath: 'inset(0 100% 0 0 round 999px)' }}
        animate={{ clipPath: 'inset(0 0% 0 0 round 999px)' }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      >
        {data.map((b) => (
          <span key={b.startM} className="h-full flex-1" style={{ background: riskColor(b.pct) }} />
        ))}
      </motion.div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Start</span>
        <span>{formatDistance(totalM)}</span>
      </div>
    </div>
  )
}
