'use client'

import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Card, PageHeader, btn } from '@/components/rs/states'
import { auth, useSession } from '@/lib/auth'
import { detectionsStore } from '@/lib/detections/store'
import { getRiderId, resetRiderId } from '@/lib/rider-id'
import { speedLog } from '@/lib/speed-log'
import { cn } from '@/lib/utils'

const SECTIONS: { h: string; p: string[] }[] = [
  {
    h: 'What RoadSense collects',
    p: [
      'Only during a ride: for each jolt the phone feels, the time, GPS position and accuracy, speed, hazard type, jolt size, about 7.5 seconds of motion-sensor signal, the phone position and sensitivity you chose, and your Real/False mark.',
      'A random rider id made on this phone. No name, phone number, contacts or photos.',
      'If you sign in: your email address, used only to sign you in. Your detections are linked to your account so you count as one rider on any phone.',
      'Kept only on this phone: recorded whole rides (if you turn recording on), your speed-warning history, and your settings.',
    ],
  },
  {
    h: 'Why',
    p: [
      'To find road hazards, confirm them when several riders feel the same spot, warn riders approaching them, and give road officials a ranked list of what to fix.',
    ],
  },
  {
    h: 'Who can see it',
    p: [
      'Everyone using RoadSense sees hazards and detections on the map: where, what type and when. Nobody sees who reported them: public lists show a scrambled stand-in, never your rider id, account or email.',
      'Location is read only while a ride is running, and on the Map or History tab when you tap the locate button. RoadSense does not track you otherwise.',
    ],
  },
  {
    h: 'Where it is stored',
    p: [
      'On your phone, and on the RoadSense server (hosted on Render) with its database on Supabase. Data is kept until you delete it.',
    ],
  },
]

export function PrivacyScreen() {
  const session = useSession()
  const [armed, setArmed] = useState<null | 'data' | 'account'>(null)
  const [busy, setBusy] = useState(false)

  const remove = async (deleteAccount: boolean) => {
    setBusy(true)
    try {
      const res = await fetch('/api/me/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await auth.header()) },
        body: JSON.stringify({ riderId: getRiderId(), deleteAccount }),
      })
      const body = (await res.json().catch(() => ({}))) as { deleted?: number; accountDeleted?: boolean; error?: string }
      if (!res.ok) throw new Error(body.error || `Error ${res.status}`)
      await detectionsStore.resetLocal()
      speedLog.clearAll()
      resetRiderId()
      if (deleteAccount) auth.signOut()
      toast.success('Your data is deleted', {
        description: `${body.deleted ?? 0} detections removed from the server${body.accountDeleted ? ', and your account' : ''}. This phone starts fresh.`,
      })
    } catch (err) {
      toast.error('Could not delete', { description: err instanceof Error ? err.message : 'Check your signal and try again.' })
    } finally {
      setBusy(false)
      setArmed(null)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <PageHeader title="Privacy and your data" description="RoadSense is built to help riders, not to watch them. Here is exactly what it keeps." />
      {SECTIONS.map((s) => (
        <Card key={s.h} className="flex flex-col gap-2 p-5">
          <h2 className="text-base font-semibold">{s.h}</h2>
          {s.p.map((t) => (
            <p key={t} className="text-sm leading-relaxed text-muted-foreground">
              {t}
            </p>
          ))}
        </Card>
      ))}
      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-base font-semibold">Delete your data</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {session
            ? 'Removes every detection from this phone and from your account on any phone, from the server and from this phone. Hazards they helped confirm are recounted without them.'
            : 'Removes every detection made on this phone, from the server and from this phone. Hazards they helped confirm are recounted without them.'}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => (armed === 'data' ? void remove(false) : setArmed('data'))}
          className={cn(btn.secondary, 'w-full border-danger/40 text-danger')}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {armed === 'data' ? 'Tap again to delete. This cannot be undone' : 'Delete my data'}
        </button>
        {session && (
          <button
            type="button"
            disabled={busy}
            onClick={() => (armed === 'account' ? void remove(true) : setArmed('account'))}
            className={cn(btn.ghost, 'w-full text-danger')}
          >
            {armed === 'account' ? 'Tap again to delete your data and account' : 'Delete my data and my account'}
          </button>
        )}
      </Card>
      <p className="text-sm text-muted-foreground">
        Questions: open an issue at{' '}
        <a href="https://github.com/dark123-art/road-safety/issues" className="underline" target="_blank" rel="noopener noreferrer">
          github.com/dark123-art/road-safety
        </a>
        .
      </p>
    </div>
  )
}
