'use client'

import { useId, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'

interface SliderFieldProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit: string
  onChange: (value: number) => void
  hint?: string
  className?: string
}

export function SliderField({ label, value, min, max, step = 1, unit, onChange, hint, className }: SliderFieldProps) {
  const id = useId()
  const fill = ((value - min) / (max - min)) * 100
  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <output htmlFor={id} className="text-lg font-semibold tabular-nums">
          {value}
          <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="rs-range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={`${value} ${unit}`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${fill}%` } as CSSProperties}
      />
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-xs leading-relaxed text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
