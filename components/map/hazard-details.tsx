'use client'

import { CircleCheck, Hammer, Moon } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/components/providers/app-provider'
import { Chip, HazardStateChip, riskTone } from '@/components/rs/chips'
import { HazardBadge } from '@/components/rs/hazard-icon'
import { btn } from '@/components/rs/states'
import { CROWD } from '@/lib/config'
import { formatDistance } from '@/lib/geo'
import { HAZARD_META } from '@/lib/hazard-meta'
import type { Hazard, Stretch } from '@/lib/types'
import { cn } from '@/lib/utils'

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

function Progress({ value, max, label, tone = 'primary' }: { value: number; max: number; label: string; tone?: 'primary' | 'safe' }) {
  const pct = Math.min(100, (value / max) * 100)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">
          {value} of {max}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <motion.div
          className={cn('h-full rounded-full', tone === 'safe' ? 'bg-safe' : 'bg-primary')}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
        />
      </div>
    </div>
  )
}

export function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-muted px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

export function HazardDetails({ hazard }: { hazard: Hazard }) {
  const { sendPass } = useApp()
  const [busy, setBusy] = useState(false)
  const meta = HAZARD_META[hazard.type]
  const dayCount = Math.max(0, hazard.riders - hazard.nightCount)

  const markRepaired = async () => {
    setBusy(true)
    await sendPass({ hazardId: hazard.id, riderId: 'officer', jolted: false, at: new Date().toISOString(), officerRepair: true }, { silent: true })
    setBusy(false)
    toast.success(`${meta.label} marked as repaired`, { description: hazard.place })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <HazardBadge kind={hazard.type} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="text-lg font-semibold leading-tight">{meta.label}</h2>
          <p className="truncate text-sm text-muted-foreground">{hazard.place}</p>
          <HazardStateChip hazard={hazard} />
        </div>
      </div>

      <Progress value={Math.min(hazard.riders, hazard.ridersNeeded)} max={hazard.ridersNeeded} label="Riders who felt it" />
      {hazard.confirmed && !hazard.fixed && (
        <Progress value={hazard.cleanPasses} max={CROWD.cleanPassesToFix} label="Clean passes since last report" tone="safe" />
      )}

      <dl className="grid grid-cols-2 gap-2">
        <Fact label="Average jolt" value={`${hazard.jolt.toFixed(1)} m/s²`} />
        <Fact label="Average speed" value={`${Math.round(hazard.speedKmh)} km/h`} />
        <Fact label="Safe speed" value={`${hazard.safeSpeedKmh} km/h`} />
        <Fact label="First seen" value={dateFmt.format(new Date(hazard.firstSeen))} />
      </dl>

      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Moon className="size-4" aria-hidden="true" />
        {hazard.nightCount} at night · {dayCount} by day
      </div>

      <p className="text-pretty rounded-xl border p-3 text-sm leading-relaxed">
        <span className="font-semibold">Suggested fix: </span>
        {meta.fix}
      </p>

      {hazard.fixed ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-safe">
          <CircleCheck className="size-5" aria-hidden="true" />
          Repaired
        </p>
      ) : (
        <button type="button" className={btn.secondary} onClick={markRepaired} disabled={busy}>
          <Hammer className="size-4" aria-hidden="true" />
          {busy ? 'Saving' : 'Mark as repaired'}
        </button>
      )}
    </div>
  )
}

export function StretchDetails({ stretch }: { stretch: Stretch }) {
  const pct = Math.round(stretch.meanSqueezePct)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-danger text-lg font-bold text-on-signal">{stretch.id}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="text-lg font-semibold leading-tight">Overtaking stretch</h2>
          <p className="truncate text-sm text-muted-foreground">{stretch.place}</p>
          <Chip tone={riskTone(pct)} className="self-start">
            {pct}% squeeze chance
          </Chip>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <Fact label="Length" value={formatDistance(stretch.lengthM)} />
        <Fact label="Shortest sight" value={`${Math.round(stretch.minSightM)} m`} />
      </dl>
      <p className="text-pretty rounded-xl border p-3 text-sm leading-relaxed">
        <span className="font-semibold">Suggested fix: </span>
        {stretch.fix}
      </p>
    </div>
  )
}
