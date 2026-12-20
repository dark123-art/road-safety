import { Activity, CircleDot, Mountain, TriangleAlert, Waves, type LucideIcon } from 'lucide-react'
import type { FixKind } from '@/lib/priority'
import { cn } from '@/lib/utils'

export const KIND_ICON: Record<FixKind, LucideIcon> = {
  pothole: CircleDot,
  speed_breaker: Mountain,
  rough_patch: Waves,
  bump: Activity,
  overtake: TriangleAlert,
}

export const KIND_LETTER: Record<FixKind, string> = {
  pothole: 'P',
  speed_breaker: 'SB',
  rough_patch: 'R',
  bump: 'J',
  overtake: 'S',
}

export function HazardBadge({
  kind,
  size = 'md',
  className,
}: {
  kind: FixKind
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const Icon = KIND_ICON[kind]
  const overtake = kind === 'overtake'
  return (
    <span
      className={cn(
        'relative flex shrink-0 items-center justify-center rounded-xl',
        overtake ? 'bg-danger/14 text-danger' : 'bg-primary/16 text-primary-ink',
        size === 'sm' && 'size-9',
        size === 'md' && 'size-11',
        size === 'lg' && 'size-16 rounded-2xl',
        className,
      )}
      aria-hidden="true"
    >
      <Icon className={cn(size === 'lg' ? 'size-8' : size === 'md' ? 'size-5' : 'size-4')} />
    </span>
  )
}
