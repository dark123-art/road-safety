'use client'

import { motion, useReducedMotion } from 'motion/react'
import { DETECTION } from '@/lib/config'
import { cn } from '@/lib/utils'

interface JoltMeterProps {
  level: number
  threshold: number
  flashKey: number
  active: boolean
}

export function JoltMeter({ level, threshold, flashKey, active }: JoltMeterProps) {
  const reduce = useReducedMotion()
  const max = threshold * DETECTION.meterMaxRatio
  const pct = Math.min(100, (level / max) * 100)
  const markerPct = (1 / DETECTION.meterMaxRatio) * 100
  const over = level >= threshold

  return (
    <motion.div
      key={flashKey}
      animate={flashKey && !reduce ? { x: [0, -6, 6, -4, 4, 0] } : undefined}
      transition={{ duration: 0.4 }}
      className="relative overflow-hidden rounded-2xl border bg-card p-4 shadow-card"
    >
      {flashKey > 0 && (
        <motion.span
          initial={{ opacity: 0.55 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.9 }}
          className="pointer-events-none absolute inset-0 bg-primary"
          aria-hidden="true"
        />
      )}
      <div className="relative flex items-baseline justify-between">
        <span className="text-sm font-medium text-muted-foreground" title="Jolt divided by the usual road noise">Jolt score</span>
        <span className={cn('text-sm font-semibold', over ? 'text-primary-ink' : 'text-muted-foreground')}>
          {active ? `${level.toFixed(1)} / ${threshold.toFixed(1)}` : 'Off'}
        </span>
      </div>
      <div
        className="relative mt-3 h-4 rounded-full bg-muted"
        role="meter"
        aria-label="Jolt level"
        aria-valuemin={0}
        aria-valuemax={Number(max.toFixed(1))}
        aria-valuenow={Number(level.toFixed(1))}
        aria-valuetext={`Jolt score ${level.toFixed(1)}, hazard at ${threshold.toFixed(1)}`}
      >
        <motion.div
          className={cn('absolute inset-y-0 left-0 rounded-full', over ? 'bg-primary' : 'bg-foreground/70')}
          animate={{ width: `${active ? pct : 0}%` }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        />
        <span
          className="absolute -inset-y-1.5 w-1 -translate-x-1/2 rounded-full bg-primary"
          style={{ left: `${markerPct}%` }}
          aria-hidden="true"
        />
      </div>
      <div className="relative mt-2 flex justify-between text-xs text-muted-foreground">
        <span>Smooth</span>
        <span style={{ marginLeft: `${markerPct - 20}%` }}>Hazard</span>
        <span>Hard</span>
      </div>
    </motion.div>
  )
}
