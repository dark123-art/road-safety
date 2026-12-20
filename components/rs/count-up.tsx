'use client'

import { animate, useMotionValue, useReducedMotion, useTransform, motion } from 'motion/react'
import { useEffect } from 'react'

interface CountUpProps {
  value: number
  decimals?: number
  suffix?: string
  className?: string
  duration?: number
}

export function CountUp({ value, decimals = 0, suffix = '', className, duration = 0.7 }: CountUpProps) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(value)
  const text = useTransform(mv, (v) => `${v.toFixed(decimals)}${suffix}`)

  useEffect(() => {
    if (reduce) {
      mv.set(value)
      return
    }
    const controls = animate(mv, value, { duration, ease: [0.22, 1, 0.36, 1] })
    return () => controls.stop()
  }, [value, reduce, mv, duration])

  return <motion.span className={className}>{text}</motion.span>
}
