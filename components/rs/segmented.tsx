'use client'

import { motion } from 'motion/react'
import { useId } from 'react'
import { cn } from '@/lib/utils'

export interface SegmentOption<T extends string> {
  value: T
  label: string
  icon?: React.ComponentType<{ className?: string }>
}

interface SegmentedProps<T extends string> {
  label: string
  value: T
  options: SegmentOption<T>[]
  onChange: (value: T) => void
  size?: 'md' | 'lg'
  className?: string
  hideLabel?: boolean
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  size = 'md',
  className,
  hideLabel,
}: SegmentedProps<T>) {
  const id = useId()
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <span id={id} className={cn('text-sm font-medium text-muted-foreground', hideLabel && 'sr-only')}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="flex rounded-xl bg-muted p-1"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
          e.preventDefault()
          const i = options.findIndex((o) => o.value === value)
          const next = options[(i + (e.key === 'ArrowRight' ? 1 : options.length - 1)) % options.length]
          onChange(next.value)
          const el = e.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)
          el?.focus()
        }}
      >
        {options.map((o) => {
          const active = o.value === value
          const Icon = o.icon
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              data-value={o.value}
              onClick={() => onChange(o.value)}
              className={cn(
                'relative flex flex-1 items-center justify-center gap-2 rounded-lg px-3 font-medium transition-colors',
                size === 'lg' ? 'h-12 text-base' : 'h-10 text-sm',
                active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {active && (
                <motion.span
                  layoutId={`seg-${id}`}
                  className="absolute inset-0 rounded-lg bg-card shadow-card"
                  transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                />
              )}
              {Icon && <Icon className="relative size-4" />}
              <span className="relative">{o.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
