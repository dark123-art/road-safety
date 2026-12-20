'use client'

import { animate, motion, useDragControls, useMotionValue } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

export type Snap = 0 | 1 | 2
const PEEK = 128
const SNAP_LABEL = ['collapsed', 'half open', 'fully open']

/** Phone-only sheet over the map with peek, half and full snap points. Drag the handle or tap it to cycle. */
export function DraggableSheet({
  snap,
  onSnapChange,
  header,
  children,
  className,
}: {
  snap: Snap
  onSnapChange: (s: Snap) => void
  header: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  const y = useMotionValue(10000)
  const controls = useDragControls()

  useLayoutEffect(() => {
    const parent = ref.current?.parentElement
    if (!parent) return
    const ro = new ResizeObserver(() => setHeight(parent.clientHeight))
    ro.observe(parent)
    setHeight(parent.clientHeight)
    return () => ro.disconnect()
  }, [])

  const sheetH = Math.round(height * 0.92)
  const snaps = [sheetH - PEEK, Math.round(sheetH * 0.45), 0]

  useEffect(() => {
    if (!height) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const c = animate(y, snaps[snap], reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 38 })
    return () => c.stop()
    // snaps derive from height
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, height, y])

  return (
    <motion.div
      ref={ref}
      role="region"
      aria-label={`Details, ${SNAP_LABEL[snap]}`}
      style={{ y, height: sheetH || undefined, opacity: height ? 1 : 0 }}
      drag="y"
      dragControls={controls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: snaps[0] }}
      dragElastic={0.06}
      onDragEnd={(_, info) => {
        const projected = y.get() + info.velocity.y * 0.18
        let best: Snap = 0
        snaps.forEach((s, i) => {
          if (Math.abs(s - projected) < Math.abs(snaps[best] - projected)) best = i as Snap
        })
        if (best === snap) animate(y, snaps[best], { type: 'spring', stiffness: 380, damping: 38 })
        onSnapChange(best)
      }}
      className={cn('absolute inset-x-0 bottom-0 z-[500] flex flex-col rounded-t-3xl border bg-popover text-popover-foreground shadow-float', className)}
    >
      <div className="shrink-0 cursor-grab touch-none px-5 pb-3 pt-2 active:cursor-grabbing" onPointerDown={(e) => controls.start(e)}>
        <button
          type="button"
          onClick={() => onSnapChange(snap === 2 ? 0 : ((snap + 1) as Snap))}
          aria-label={snap === 2 ? 'Collapse details' : 'Expand details'}
          className="mx-auto flex h-6 w-16 items-center justify-center"
        >
          <span className="h-1.5 w-10 rounded-full bg-muted-foreground/35" />
        </button>
        {header}
      </div>
      <div className={cn('flex-1 px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]', snap === 2 ? 'overflow-y-auto' : 'overflow-hidden')}>{children}</div>
    </motion.div>
  )
}
