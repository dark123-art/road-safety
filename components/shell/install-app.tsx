'use client'

import { Download, Share, Smartphone, SquarePlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from '@/components/rs/sheet'
import { btn } from '@/components/rs/states'
import { ANDROID_APK_URL } from '@/lib/config'
import { isNativeApp } from '@/lib/sensors/native-source'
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

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  )
}

type Kind = 'hidden' | 'android' | 'ios' | 'desktop'

/**
 * Top-bar Install button.
 * - Android: the RoadSense Android app (APK, keeps detecting with the screen off), with the web app as a second choice.
 * - iPhone: steps to add the web app to the home screen.
 * - Computer: Chrome's own install prompt, when it offers one.
 * Hidden inside the Android app and in an already installed web app.
 */
export function InstallAppButton({ className }: { className?: string }) {
  const [kind, setKind] = useState<Kind>('hidden')
  const [canPrompt, setCanPrompt] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const update = () => {
      setCanPrompt(Boolean(deferred))
      if (isNativeApp() || isStandalone()) setKind('hidden')
      else if (/android/i.test(navigator.userAgent)) setKind('android')
      else if (isIos()) setKind('ios')
      else setKind(deferred ? 'desktop' : 'hidden')
    }
    update()
    listeners.add(update)
    return () => {
      listeners.delete(update)
    }
  }, [])

  if (kind === 'hidden') return null

  const promptWebApp = async () => {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice.catch(() => null)
    deferred = null
    setCanPrompt(false)
    setOpen(false)
  }

  const onClick = () => {
    if (kind === 'desktop') void promptWebApp()
    else setOpen(true)
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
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
      {kind === 'ios' ? (
        <Sheet open={open} onOpenChange={setOpen} title="Install RoadSense" description="It then opens full screen from your home screen, like any app, and works without signal.">
          <ol className="flex flex-col gap-3 px-5 pb-6 pt-2 text-base">
            <Step n={1}>
              Open this page in <b>Safari</b>.
            </Step>
            <Step n={2}>
              Tap <Share className="inline size-5 align-text-bottom" aria-label="Share" /> <b>Share</b> at the bottom of the screen.
            </Step>
            <Step n={3}>
              Choose <SquarePlus className="inline size-5 align-text-bottom" aria-hidden="true" /> <b>Add to Home Screen</b>, then <b>Add</b>.
            </Step>
          </ol>
          <p className="px-5 pb-6 text-sm text-muted-foreground">On iPhone, keep RoadSense open on screen during a ride: detection pauses when the screen turns off.</p>
        </Sheet>
      ) : (
        <Sheet open={open} onOpenChange={setOpen} title="Install RoadSense" description="Free. No Play Store or account needed.">
          <div className="flex flex-col gap-5 px-5 pb-6 pt-2">
            <section className="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-primary/8 p-4" aria-labelledby="apk-h">
              <h3 id="apk-h" className="flex items-center gap-2 text-base font-semibold">
                <Smartphone className="size-5 text-primary-ink" aria-hidden="true" />
                Android app (recommended)
              </h3>
              <p className="text-sm text-muted-foreground">Keeps detecting with the screen off and the phone in your pocket.</p>
              <a href={ANDROID_APK_URL} className={cn(btn.primary, 'h-14 w-full text-base')}>
                <Download className="size-5" aria-hidden="true" />
                Download RoadSense.apk
              </a>
              <ol className="flex flex-col gap-2.5 text-sm">
                <Step n={1}>When it has downloaded, tap the file (or open it from Downloads).</Step>
                <Step n={2}>
                  If asked, tap <b>Settings</b> and turn on <b>Allow from this source</b>, then go back.
                </Step>
                <Step n={3}>
                  Tap <b>Install</b>. If Play Protect warns, tap <b>More details → Install anyway</b>.
                </Step>
              </ol>
            </section>
            <section className="flex flex-col gap-2" aria-labelledby="web-h">
              <h3 id="web-h" className="text-sm font-semibold">Or add the web app</h3>
              <p className="text-sm text-muted-foreground">Smaller, but the screen must stay on during a ride.</p>
              {canPrompt ? (
                <button type="button" onClick={() => void promptWebApp()} className={cn(btn.secondary, 'w-full')}>
                  Add web app to home screen
                </button>
              ) : (
                <p className="text-sm">
                  In Chrome, tap <b>⋮</b> at the top right, then <b>Add to Home screen</b>.
                </p>
              )}
            </section>
          </div>
        </Sheet>
      )}
    </>
  )
}
