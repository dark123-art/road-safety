'use client'

import { Download, Share2, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Card, PageHeader, btn } from '@/components/rs/states'
import { downloadText } from '@/lib/csv'
import { tapsToCsv, type Tap, type TapKind } from '@/lib/taps'
import { cn } from '@/lib/utils'

const KEY = 'rs_taps_v1'

const BUTTONS: { kind: TapKind; label: string; className: string }[] = [
  { kind: 'pothole', label: 'Pothole', className: 'bg-danger text-white' },
  { kind: 'speed_breaker', label: 'Speed breaker', className: 'bg-caution text-black' },
  { kind: 'rough_patch', label: 'Rough road', className: 'bg-primary text-primary-foreground' },
]

const NAME: Record<TapKind, string> = { pothole: 'Pothole', speed_breaker: 'Speed breaker', rough_patch: 'Rough road', hazard: 'Hazard' }

function load(): Tap[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]')
  } catch {
    return []
  }
}

const clock = (ms: number, tenths = false) => {
  const d = new Date(ms)
  const s = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
  return tenths ? `${s}.${Math.floor(d.getMilliseconds() / 100)}` : s
}

/**
 * For a second phone, held by a pillion rider or someone watching: tap a button the moment the bike
 * hits each real hazard. The taps are later matched by time to what RoadSense detected (History > Check with taps).
 */
export function MarkScreen() {
  const [taps, setTaps] = useState<Tap[]>([])
  const [now, setNow] = useState(0)
  const [flash, setFlash] = useState<TapKind | null>(null)
  const lock = useRef<{ release: () => Promise<void> } | null>(null)

  useEffect(() => {
    setTaps(load())
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 100)
    // Keep the screen on while this page is open.
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    const grab = () => {
      if (document.visibilityState === 'visible') void nav.wakeLock?.request('screen').then((l) => (lock.current = l)).catch(() => {})
    }
    grab()
    document.addEventListener('visibilitychange', grab)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', grab)
      void lock.current?.release().catch(() => {})
    }
  }, [])

  const save = (next: Tap[]) => {
    setTaps(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {}
  }

  const mark = (kind: TapKind) => {
    save([...taps, { at: Date.now(), kind }])
    try {
      navigator.vibrate?.(60)
    } catch {}
    setFlash(kind)
    setTimeout(() => setFlash(null), 250)
  }

  const fileName = () => `roadsense-taps-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`

  const share = async () => {
    const text = tapsToCsv(taps)
    const file = new File([text], fileName(), { type: 'text/csv' })
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
    if (nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'RoadSense taps' })
        return
      } catch {
        /* cancelled: fall back to download */
      }
    }
    downloadText(fileName(), text)
  }

  const last = taps[taps.length - 1]

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader
        title="Hazard marker"
        description="For a second phone, held by the pillion rider. Tap the moment the bike goes over each real hazard. Afterwards, load the taps on the riding phone: History > Check with taps."
      />

      <Card className="flex items-baseline justify-between gap-3 p-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">This phone’s clock</p>
          <p className="font-mono text-3xl font-bold tabular-nums">{now ? clock(now, true) : '--:--:--'}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium text-muted-foreground">Taps</p>
          <p className="text-3xl font-bold tabular-nums">{taps.length}</p>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3">
        {BUTTONS.map((b) => (
          <button
            key={b.kind}
            type="button"
            onClick={() => mark(b.kind)}
            className={cn(
              'h-28 select-none rounded-3xl text-2xl font-bold shadow-sm transition-transform active:scale-[0.97] touch-manipulation',
              b.className,
              flash === b.kind && 'ring-4 ring-foreground',
            )}
          >
            {b.label}
          </button>
        ))}
      </div>

      <p className="text-center text-sm text-muted-foreground" role="status" aria-live="polite">
        {last ? `Last: ${NAME[last.kind]} at ${clock(last.at, true)}` : 'No taps yet'}
      </p>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={btn.secondary} disabled={!taps.length} onClick={() => save(taps.slice(0, -1))}>
          <Undo2 className="size-4" aria-hidden="true" />
          Undo last
        </button>
        <button type="button" className={btn.primary} disabled={!taps.length} onClick={() => void share()}>
          <Share2 className="size-4" aria-hidden="true" />
          Send taps
        </button>
        <button type="button" className={btn.ghost} disabled={!taps.length} onClick={() => downloadText(fileName(), tapsToCsv(taps))}>
          <Download className="size-4" aria-hidden="true" />
          Download CSV
        </button>
        <button
          type="button"
          className={cn(btn.ghost, 'text-danger')}
          disabled={!taps.length}
          onClick={() => {
            if (confirm(`Delete all ${taps.length} taps from this phone? Send them first if you need them.`)) {
              save([])
              toast('Taps cleared')
            }
          }}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          Clear
        </button>
      </div>

      <Card className="flex flex-col gap-2 p-4 text-sm leading-relaxed text-muted-foreground">
        <p className="font-semibold text-foreground">How to use it</p>
        <p>1. Both phones: Settings &gt; Date and time &gt; set automatically, so the clocks agree.</p>
        <p>2. Rider starts a ride in RoadSense on the riding phone. The pillion opens this page on the second phone.</p>
        <p>3. The pillion taps at every real hazard the bike goes over, ideally right as the wheel hits it. The rider never taps while riding.</p>
        <p>4. After the ride, tap Send taps and get the file to the riding phone (WhatsApp, email, Bluetooth).</p>
        <p>5. On the riding phone: History &gt; Check with taps &gt; choose the file. Each detection is marked Real or False, and missed hazards are listed.</p>
      </Card>
    </div>
  )
}
