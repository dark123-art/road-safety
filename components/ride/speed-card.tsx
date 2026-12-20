'use client'

import { Gauge } from 'lucide-react'
import { Card } from '@/components/rs/states'
import { useSpeedEvents } from '@/lib/speed-log'
import { speedStats } from '@/lib/speed-stats'

/** Did riders slow down when warned? This phone's numbers (real rides first, demo rides if there are none). */
export function SpeedSafetyCard() {
  const events = useSpeedEvents()
  const real = events.filter((e) => e.source === 'phone')
  const demo = !real.length && events.length > 0
  const s = speedStats(demo ? events : real)
  if (!s.warnings) return null
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <Gauge className="size-5 text-primary-ink" aria-hidden="true" />
        <h2 className="text-sm font-semibold">{`Speed safety${demo ? ' (demo rides)' : ''}`}</h2>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-muted px-3 py-2">
          <p className="text-xs text-muted-foreground">Warnings</p>
          <p className="text-2xl font-semibold tabular-nums">{s.warnings}</p>
        </div>
        <div className="rounded-xl bg-muted px-3 py-2">
          <p className="text-xs text-muted-foreground">Slowed in time</p>
          <p className="text-2xl font-semibold tabular-nums text-safe">{s.slowedPct === null ? '–' : `${s.slowedPct}%`}</p>
        </div>
        <div className="rounded-xl bg-muted px-3 py-2">
          <p className="text-xs text-muted-foreground">Speed drop</p>
          <p className="text-lg font-semibold tabular-nums">{s.avgWarnedKmh === null ? '–' : `${s.avgWarnedKmh}→${s.avgAtHazardKmh}`}</p>
        </div>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {s.tooFast
          ? `${s.tooFast} times the rider was too fast when warned; ${s.slowedInTime} slowed to within 5 km/h of the safe speed by the hazard. Speeds in km/h.`
          : 'Every warning so far came when the rider was already at a safe speed.'}
      </p>
    </Card>
  )
}
