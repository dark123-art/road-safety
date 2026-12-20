'use client'

import { motion } from 'motion/react'
import { CountUp } from '@/components/rs/count-up'
import { riskBand } from '@/lib/risk'
import { cn } from '@/lib/utils'

const BAND_STROKE = { safe: 'stroke-safe', caution: 'stroke-caution', danger: 'stroke-danger' } as const
const BAND_TEXT = { safe: 'text-safe', caution: 'text-caution', danger: 'text-danger' } as const

/** 270° radial gauge. The arc springs to the new value and the number counts up. */
export function SqueezeGauge({
  pct,
  size = 220,
  label = 'Squeeze chance',
  className,
}: {
  pct: number
  size?: number
  label?: string
  className?: string
}) {
  const band = riskBand(pct)
  const r = 42
  const sweep = 0.75
  const path = describeArc(50, 50, r, 135, 135 + 360 * sweep)
  return (
    <div className={cn('relative shrink-0', className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="size-full" role="img" aria-label={`${label} ${Math.round(pct)} percent`}>
        <path d={path} fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-muted" />
        <motion.path
          d={path}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          className={cn(BAND_STROKE[band], 'transition-[stroke] duration-500')}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: Math.max(0.001, pct / 100) }}
          transition={{ type: 'spring', stiffness: 90, damping: 20 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-2" aria-hidden="true">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
        <span className={cn('flex items-baseline font-semibold leading-none tracking-tight', BAND_TEXT[band])} style={{ fontSize: size * 0.26 }}>
          <CountUp value={pct} />
          <span className="text-[0.45em]">%</span>
        </span>
      </div>
    </div>
  )
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const s = polar(cx, cy, r, startDeg)
  const e = polar(cx, cy, r, endDeg)
  const large = endDeg - startDeg > 180 ? 1 : 0
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`
}
