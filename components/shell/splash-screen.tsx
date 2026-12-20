'use client'

import { useEffect, useState } from 'react'

export const SPLASH_SEEN_KEY = 'rs-splash-seen'

/** Runs before first paint so returning visitors in the same session never see a flash of the splash. */
export const splashSeenScript = `try{if(sessionStorage.getItem('${SPLASH_SEEN_KEY}'))document.documentElement.dataset.splashSeen='1'}catch(e){}`

const SPLASH_MS = 2200
const REDUCED_SPLASH_MS = 700

export function SplashScreen() {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    if (document.documentElement.dataset.splashSeen) {
      setVisible(false)
      return
    }
    try {
      sessionStorage.setItem(SPLASH_SEEN_KEY, '1')
    } catch {}
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => setVisible(false), reduced ? REDUCED_SPLASH_MS : SPLASH_MS)
    return () => window.clearTimeout(timer)
  }, [])

  if (!visible) return null

  return (
    <div
      className="rs-splash fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-background text-foreground"
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">Loading RoadSense</span>

      <div
        className="rs-splash-tile relative flex size-24 items-center justify-center overflow-hidden rounded-[28px] bg-primary shadow-lg"
        aria-hidden="true"
      >
        <span className="rs-splash-edge absolute inset-y-3 left-5 w-1 rounded-full bg-primary-foreground/70" />
        <span className="rs-splash-edge absolute inset-y-3 right-5 w-1 rounded-full bg-primary-foreground/70" />
        <span className="rs-splash-lane h-full w-2" />
      </div>

      <div className="flex flex-col items-center gap-2" aria-hidden="true">
        <span className="rs-splash-word text-3xl font-semibold tracking-tight">RoadSense</span>
        <span className="rs-splash-tagline text-sm leading-relaxed text-muted-foreground">
          Know the road before you ride it
        </span>
      </div>

      <div className="rs-splash-track h-1 w-40 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className="rs-splash-fill block h-full w-full rounded-full bg-primary" />
      </div>
    </div>
  )
}
