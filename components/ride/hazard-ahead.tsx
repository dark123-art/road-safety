'use client'

import { motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { HazardBadge } from '@/components/rs/hazard-icon'
import { HAZARD_META } from '@/lib/hazard-meta'
import type { Hazard } from '@/lib/types'
import { SPEED_TOLERANCE_KMH } from '@/lib/speed-stats'
import { speakWarning } from '@/lib/voice'

interface HazardAheadProps {
  hazard: Hazard
  distanceM: number
  replay?: boolean
  /** Speak it here (only the replay demo: real rides are spoken by the ride itself, on any tab). */
  speak?: boolean
  /** The rider's speed now; shown in red when above the safe speed. */
  speedKmh?: number | null
}

function useSpokenWarning(hazard: Hazard, enabled: boolean) {
  const spokenFor = useRef<string | null>(null)
  useEffect(() => {
    if (!enabled || spokenFor.current === hazard.id) return
    spokenFor.current = hazard.id
    void speakWarning({ kind: hazard.type, distanceM: 300, safeKmh: hazard.safeSpeedKmh, speedKmh: 0, urgent: false })
  }, [hazard, enabled])
}

export function HazardAheadBanner({ hazard, distanceM, replay, speak = false, speedKmh }: HazardAheadProps) {
  const tooFast = speedKmh != null && speedKmh > hazard.safeSpeedKmh + SPEED_TOLERANCE_KMH
  useSpokenWarning(hazard, speak)
  const meta = HAZARD_META[hazard.type]
  const d = Math.max(0, Math.round(distanceM / 10) * 10)
  return (
    <motion.div
      initial={{ y: -24, opacity: 0, scale: 0.98 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: -24, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
      role="alert"
      aria-live="assertive"
      className="flex items-center gap-4 rounded-2xl bg-primary p-4 text-primary-foreground shadow-float"
    >
      <HazardBadge kind={hazard.type} size="lg" className="bg-primary-foreground text-primary" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-bold uppercase tracking-wider">
          {replay ? 'Replay · ' : ''}
          {`${meta.label} ahead`}
        </span>
        <span className="text-5xl font-bold leading-none tracking-tight">
          {d}
          <span className="ml-1 text-2xl">m</span>
        </span>
        {tooFast && (
          <span className="mt-1.5 self-start rounded-md bg-danger px-2 py-0.5 text-sm font-bold text-on-signal">{`You: ${Math.round(speedKmh as number)} km/h. Slow down`}</span>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-center rounded-xl bg-primary-foreground px-3 py-2 text-primary">
        <span className="text-xs font-bold uppercase">Slow to</span>
        <span className="text-3xl font-bold leading-none">{hazard.safeSpeedKmh}</span>
        <span className="text-xs font-bold">km/h</span>
      </div>
    </motion.div>
  )
}
