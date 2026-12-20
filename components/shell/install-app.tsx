'use client'

import { Download, Share, SquarePlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from '@/components/rs/sheet'
import { cn } from '@/lib/utils'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  // Chrome on Android fires this when the app can be installed; keep it for the Install button.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    listeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach((l) => l())
  })
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Registers the service worker (production only) so the installed app opens without signal. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  return null
}

/** Top-bar button: installs the app on Android / desktop Chrome, or shows the steps on iPhone. */
export function InstallAppButton({ className }: { className?: string }) {
  const [state, setState] = useState<'hidden' | 'prompt' | 'ios' | 'manual'>('hidden')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const update = () => {
      if (isStandalone()) setState('hidden')
      else if (deferred) setState('prompt')
      else if (isIos()) setState('ios')
      else setState(/android/i.test(navigator.userAgent) ? 'manual' : 'hidden')
    }
    update()
    listeners.add(update)
    return () => {
      listeners.delete(update)
    }
  }, [])

  if (state === 'hidden') return null

  const onClick = async () => {
    if (state === 'prompt' && deferred) {
      await deferred.prompt()
      await deferred.userChoice.catch(() => null)
      deferred = null
      setState(isStandalone() ? 'hidden' : 'manual')
    } else {
      setOpen(true)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void onClick()}
        aria-label="Install app"
        className={cn(
          'flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3.5 text-sm font-semibold text-primary-foreground transition-[transform,filter] hover:brightness-105 active:scale-95',
          className,
        )}
      >
        <Download className="size-4" aria-hidden="true" />
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install app</span>
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="Install RoadSense" description="It then opens full screen from your home screen, like any app, and works without signal.">
        <ol className="flex flex-col gap-3 px-5 pb-6 pt-2 text-base">
          {state === 'ios' ? (
            <>
              <li className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">1</span>
                <span>
                  Open this page in <b>Safari</b>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">2</span>
                <span className="flex flex-wrap items-center gap-1">
                  Tap <Share className="size-5" aria-label="Share" /> <b>Share</b> at the bottom of the screen.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">3</span>
                <span className="flex flex-wrap items-center gap-1">
                  Choose <SquarePlus className="size-5" aria-hidden="true" /> <b>Add to Home Screen</b>, then <b>Add</b>.
                </span>
              </li>
            </>
          ) : (
            <>
              <li className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">1</span>
                <span>
                  Open this page in <b>Chrome</b> (not inside WhatsApp or Instagram).
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">2</span>
                <span>
                  Tap the <b>⋮</b> menu at the top right.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">3</span>
                <span>
                  Choose <b>Install app</b> (or <b>Add to Home screen</b>).
                </span>
              </li>
            </>
          )}
        </ol>
      </Sheet>
    </>
  )
}
