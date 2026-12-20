'use client'

import { motion } from 'motion/react'
import { CountUp } from '@/components/rs/count-up'
import { cn } from '@/lib/utils'

interface StatTileProps {
  label: string
  value: number | null
  unit?: string
  prefix?: string
  decimals?: number
  emptyText?: string
  chip?: React.ReactNode
  hint?: string
  hero?: boolean
  pulseKey?: number
  className?: string
}

export function StatTile({
  label,
  value,
  unit,
  prefix,
  decimals = 0,
  emptyText = '–',
  chip,
  hint,
  hero,
  pulseKey,
  className,
}: StatTileProps) {
  const number = (
    <p
      className={cn(
        'flex items-baseline gap-1 font-semibold leading-none tracking-tight tabular-nums',
        hero ? 'text-7xl sm:text-8xl' : 'text-3xl sm:text-4xl',
      )}
    >
      {value === null ? (
        <span className="text-muted-foreground">{emptyText}</span>
      ) : (
        <>
          {prefix && <span className="text-[0.55em] text-muted-foreground">{prefix}</span>}
          <CountUp value={value} decimals={decimals} duration={hero ? 0.5 : 0.7} />
        </>
      )}
      {unit && value !== null && (
        <span className={cn('font-medium tracking-normal text-muted-foreground', hero ? 'text-2xl' : 'text-sm sm:text-base')}>{unit}</span>
      )}
    </p>
  )

  return (
    <motion.div
      key={pulseKey}
      initial={pulseKey ? { scale: 0.96 } : false}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 18 }}
      className={cn(
        'flex min-w-0 flex-col rounded-2xl border bg-card shadow-card',
        hero ? 'gap-5 p-5' : 'gap-2.5 p-3 sm:gap-3 sm:p-4',
        className,
      )}
    >
      {hero ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-muted-foreground">{label}</span>
            {chip}
          </div>
          {number}
        </>
      ) : (
        <>
          <span className="truncate text-xs font-medium text-muted-foreground sm:text-sm">{label}</span>
          {number}
          {(chip || hint) && (
            <div className="mt-auto min-w-0 whitespace-nowrap">
              {chip ?? <span className="block truncate text-xs text-muted-foreground">{hint}</span>}
            </div>
          )}
        </>
      )}
    </motion.div>
  )
}
