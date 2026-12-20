'use client'

import { motion } from 'motion/react'
import { useId } from 'react'
import { cn } from '@/lib/utils'

interface ToggleRowProps {
  label: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
  icon?: React.ComponentType<{ className?: string }>
  className?: string
}

export function Switch({ checked, onChange, labelledBy, describedBy }: {
  checked: boolean
  onChange: (c: boolean) => void
  labelledBy?: string
  describedBy?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative flex h-8 w-13 shrink-0 items-center rounded-full p-1 transition-colors',
        checked ? 'bg-primary' : 'bg-muted-foreground/30',
      )}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 600, damping: 36 }}
        className={cn('size-6 rounded-full bg-card shadow-card', checked && 'ml-auto')}
      />
    </button>
  )
}

export function ToggleRow({ label, description, checked, onChange, icon: Icon, className }: ToggleRowProps) {
  const id = useId()
  return (
    <div className={cn('flex min-h-14 items-center gap-3', className)}>
      {Icon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <span id={`${id}-l`} className="text-sm font-medium">
          {label}
        </span>
        {description && (
          <span id={`${id}-d`} className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </span>
        )}
      </div>
      <Switch checked={checked} onChange={onChange} labelledBy={`${id}-l`} describedBy={description ? `${id}-d` : undefined} />
    </div>
  )
}
