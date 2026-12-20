'use client'

import { FlaskConical, Gauge, LocateOff, MapPinOff, Radar, Smartphone, Satellite, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { GATES } from '@/lib/config'
import { detectorSettings } from '@/lib/detector/settings-store'
import type { RideStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

type Tone = 'safe' | 'caution' | 'danger' | 'neutral' | 'primary'

interface StatusCopy {
  tone: Tone
  icon: LucideIcon
  title: string
  reason?: string
  fix?: string
  pulse?: boolean
}

export function statusCopy(status: RideStatus): StatusCopy {
  switch (status.kind) {
    case 'idle':
      return { tone: 'neutral', icon: Radar, title: 'Ready to ride', reason: 'Tap Start ride when you set off.' }
    case 'detecting':
      return { tone: 'safe', icon: Radar, title: 'Detecting', reason: 'Feeling the road. Ride as normal.', pulse: true }
    case 'test':
      return {
        tone: 'primary',
        icon: FlaskConical,
        title: 'Test mode',
        reason: 'Shake the phone to try it. Saved as Test, not reported as a hazard.',
        pulse: true,
      }
    case 'waiting_gps':
      return { tone: 'caution', icon: Satellite, title: 'Waiting for GPS', fix: 'Stay under open sky for a few seconds.' }
    case 'paused_gps':
      return {
        tone: 'caution',
        icon: LocateOff,
        title: 'Paused',
        reason: `GPS accuracy is ±${Math.round(status.accuracyM)} m (worse than ${GATES.maxGpsAccuracyM} m).`,
        fix: 'Move away from tall buildings or trees.',
      }
    case 'paused_speed':
      return {
        tone: 'caution',
        icon: Gauge,
        title: 'Paused',
        reason: `Speed under ${detectorSettings.get().minSpeedKmh} km/h.`,
        fix: 'Detection starts again when you speed up.',
      }
    case 'paused_motion':
      if (status.unavailable)
        return {
          tone: 'danger',
          icon: Smartphone,
          title: 'Paused',
          reason: 'The browser is not giving motion data.',
          fix: 'Open RoadSense in Chrome or Safari (not inside WhatsApp or Instagram), turn off battery saver and keep the screen on.',
        }
      return {
        tone: 'danger',
        icon: Smartphone,
        title: 'Paused',
        reason: 'No motion permission.',
        fix: 'Open browser settings and allow Motion & orientation.',
      }
    case 'paused_location':
      return {
        tone: 'danger',
        icon: MapPinOff,
        title: 'Paused',
        reason: 'No location permission.',
        fix: 'Allow location so reports land on the right spot. Test mode still works.',
      }
  }
}

const TONE: Record<Tone, string> = {
  safe: 'border-safe/30 bg-safe/10 text-safe',
  caution: 'border-caution/35 bg-caution/12 text-caution',
  danger: 'border-danger/35 bg-danger/10 text-danger',
  neutral: 'border-border bg-muted/60 text-muted-foreground',
  primary: 'border-primary/40 bg-primary/12 text-primary-ink',
}

const DOT: Record<Tone, string> = {
  safe: 'bg-safe',
  caution: 'bg-caution',
  danger: 'bg-danger',
  neutral: 'bg-muted-foreground',
  primary: 'bg-primary',
}

export function StatusBanner({ status }: { status: RideStatus }) {
  const c = statusCopy(status)
  const Icon = c.icon
  return (
    <div role="status" aria-live="polite" className={cn('overflow-hidden rounded-2xl border transition-colors', TONE[c.tone])}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={status.kind}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
          className="flex items-start gap-3 p-4"
        >
          <span className="relative mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-current/12">
            <Icon className="size-5" aria-hidden="true" />
            {c.pulse && (
              <span className="absolute -right-0.5 -top-0.5 flex size-3">
                <span className={cn('absolute inset-0 animate-ping rounded-full opacity-70 motion-reduce:hidden', DOT[c.tone])} />
                <span className={cn('relative size-3 rounded-full border-2 border-card', DOT[c.tone])} />
              </span>
            )}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-base font-semibold">{c.title}</p>
            {c.reason && <p className="text-sm leading-relaxed text-foreground">{c.reason}</p>}
            {c.fix && <p className="text-sm leading-relaxed text-muted-foreground">{c.fix}</p>}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
