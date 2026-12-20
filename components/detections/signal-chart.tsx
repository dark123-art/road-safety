'use client'

import { useId } from 'react'
import type { SignalClip } from '@/lib/detector/engine'

interface SignalChartProps {
  clip: SignalClip
  /** Seconds shown either side of the trigger. */
  from?: number
  to?: number
  className?: string
}

/** The raw jolt signal around one detection. The vertical line is the moment the detector fired. */
export function SignalChart({ clip, from = -1.5, to = 1.5, className }: SignalChartProps) {
  const id = useId()
  const W = 320
  const H = 96
  const pad = 4
  const pts: [number, number][] = []
  let peak = 1
  for (let i = 0; i < clip.t.length; i++) {
    if (clip.t[i] < from || clip.t[i] > to) continue
    pts.push([clip.t[i], clip.mag[i]])
    peak = Math.max(peak, Math.abs(clip.mag[i]))
  }
  const x = (t: number) => pad + ((t - from) / (to - from)) * (W - 2 * pad)
  const y = (v: number) => H / 2 - (v / peak) * (H / 2 - pad)
  const line = pts.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full rounded-xl bg-muted" role="img" aria-labelledby={`${id}-c`}>
        <line x1={pad} x2={W - pad} y1={H / 2} y2={H / 2} stroke="currentColor" className="text-border" strokeWidth={1} />
        <line x1={x(0)} x2={x(0)} y1={pad} y2={H - pad} className="stroke-primary" strokeWidth={1.5} strokeDasharray="3 3" />
        {line && <polyline points={line} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={1.4} strokeLinejoin="round" />}
      </svg>
      <figcaption id={`${id}-c`} className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{`${from} s`}</span>
        <span>{`Jolt signal, peak ±${peak.toFixed(1)} m/s². Dashed line: detector fired.`}</span>
        <span>{`+${to} s`}</span>
      </figcaption>
    </figure>
  )
}
