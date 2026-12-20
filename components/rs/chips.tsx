import { ArrowDown, ArrowUp, CircleCheck, Clock, Minus, ShieldAlert, ShieldCheck } from 'lucide-react'
import { RISK_BANDS } from '@/lib/config'
import type { Hazard, Rating } from '@/lib/types'
import { cn } from '@/lib/utils'

export type Tone = 'safe' | 'caution' | 'danger' | 'neutral' | 'primary'

const TONE: Record<Tone, string> = {
  safe: 'bg-safe/14 text-safe',
  caution: 'bg-caution/16 text-caution',
  danger: 'bg-danger/14 text-danger',
  neutral: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/18 text-primary-ink',
}

export function Chip({
  tone = 'neutral',
  icon: Icon,
  children,
  className,
}: {
  tone?: Tone
  icon?: React.ComponentType<{ className?: string }>
  children: React.ReactNode
  className?: string
}) {
  return (
    <span className={cn('inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors duration-300 animate-in fade-in zoom-in-90 motion-reduce:animate-none', TONE[tone], className)}>
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {children}
    </span>
  )
}

const RATING: Record<Rating, { tone: Tone; label: string; icon: typeof ArrowUp }> = {
  high: { tone: 'danger', label: 'High', icon: ArrowUp },
  medium: { tone: 'caution', label: 'Medium', icon: Minus },
  low: { tone: 'safe', label: 'Low', icon: ArrowDown },
}

export function RatingChip({ rating, className }: { rating: Rating; className?: string }) {
  const r = RATING[rating]
  return (
    <Chip tone={r.tone} icon={r.icon} className={className}>
      {r.label}
    </Chip>
  )
}

export function riskTone(pct: number): Tone {
  if (pct >= RISK_BANDS.dangerPct) return 'danger'
  if (pct >= RISK_BANDS.cautionPct) return 'caution'
  return 'safe'
}

export function riskWord(pct: number) {
  if (pct >= RISK_BANDS.dangerPct) return 'High risk'
  if (pct >= RISK_BANDS.cautionPct) return 'Some risk'
  return 'Low risk'
}

export function HazardStateChip({ hazard }: { hazard: Hazard }) {
  if (hazard.fixed)
    return (
      <Chip tone="safe" icon={CircleCheck}>
        Likely fixed
      </Chip>
    )
  if (hazard.confirmed)
    return (
      <Chip tone="danger" icon={ShieldAlert}>
        Confirmed
      </Chip>
    )
  return (
    <Chip tone="neutral" icon={Clock}>
      {`Pending ${hazard.riders}/${hazard.ridersNeeded}`}
    </Chip>
  )
}

export function GpsChip({ accuracyM }: { accuracyM: number | null }) {
  if (accuracyM === null) return <Chip>No fix</Chip>
  if (accuracyM <= 12)
    return (
      <Chip tone="safe" icon={ShieldCheck}>
        Good
      </Chip>
    )
  if (accuracyM <= 35) return <Chip tone="caution">OK</Chip>
  return (
    <Chip tone="danger" icon={ShieldAlert}>
      Bad
    </Chip>
  )
}
