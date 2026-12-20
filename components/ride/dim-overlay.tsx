'use client'

import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { DIM } from '@/lib/config'

const RING_R = 44
const RING_C = 2 * Math.PI * RING_R

export function DimOverlay({ onUnlock, hazardText }: { onUnlock: () => void; hazardText?: string | null }) {
  const [now, setNow] = useState(() => new Date())
  const [progress, setProgress] = useState(0)
  const holdStart = useRef<number | null>(null)
  const raf = useRef(0)
  const taps = useRef<number[]>([])
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.focus()
    const id = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const tick = () => {
    if (holdStart.current === null) return
    const p = Math.min(1, (performance.now() - holdStart.current) / DIM.holdToUnlockMs)
    setProgress(p)
    if (p >= 1) {
      holdStart.current = null
      onUnlock()
      return
    }
    raf.current = requestAnimationFrame(tick)
  }

  const startHold = () => {
    holdStart.current = performance.now()
    raf.current = requestAnimationFrame(tick)
  }
  const endHold = () => {
    holdStart.current = null
    cancelAnimationFrame(raf.current)
    setProgress(0)
  }
  const onTap = () => {
    const t = performance.now()
    taps.current = [...taps.current.filter((x) => t - x < DIM.tripleTapWindowMs), t]
    if (taps.current.length >= 3) onUnlock()
  }

  return (
    <motion.div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Screen dimmed. Hold for one second or tap three times to unlock."
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex touch-none select-none flex-col items-center justify-center gap-10 outline-none"
      style={{ background: '#000', color: '#5b6573' }}
      onPointerDown={startHold}
      onPointerUp={endHold}
      onPointerLeave={endHold}
      onPointerCancel={endHold}
      onClick={onTap}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') onUnlock()
      }}
    >
      <p className="text-7xl font-light tracking-tight" aria-hidden="true">
        {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </p>
      <p className="text-sm" aria-live="assertive">
        {hazardText ?? 'Still detecting. Warnings will light up the screen.'}
      </p>
      <div className="relative flex size-28 items-center justify-center" aria-hidden="true">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          <circle cx="50" cy="50" r={RING_R} fill="none" stroke="#1c2129" strokeWidth="5" />
          <circle
            cx="50"
            cy="50"
            r={RING_R}
            fill="none"
            stroke="#ff7a2e"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - progress)}
          />
        </svg>
        <span className="text-xs font-medium">Hold</span>
      </div>
      <p className="text-xs">Hold 1 second or tap 3 times to unlock</p>
    </motion.div>
  )
}
