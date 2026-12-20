'use client'

import { LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Sheet } from '@/components/rs/sheet'
import { btn } from '@/components/rs/states'
import { accountSheet, auth, useAccountSheetOpen, useSession } from '@/lib/auth'
import { cn } from '@/lib/utils'

/** Whether this server has sign-in set up. False on a local copy without Supabase. */
export function useAuthEnabled(): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    void auth.enabled().then(setOn)
  }, [])
  return on
}

/** Top-bar account button: a person icon when signed out, the email's first letter when signed in. */
export function AccountButton() {
  const enabled = useAuthEnabled()
  const session = useSession()
  if (!enabled) return null
  return (
    <button
      type="button"
      onClick={() => accountSheet.open()}
      aria-label={session ? `Account: ${session.email ?? 'signed in'}` : 'Sign in'}
      title={session ? (session.email ?? 'Signed in') : 'Sign in'}
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent active:scale-95',
        session ? 'text-primary-ink' : 'text-muted-foreground',
      )}
    >
      {session?.email ? (
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold uppercase text-primary-foreground">
          {session.email[0]}
        </span>
      ) : (
        <UserRound className="size-5" aria-hidden="true" />
      )}
    </button>
  )
}

/** The sign-in / account sheet. Mounted once in the app shell. */
export function AccountSheet() {
  const open = useAccountSheetOpen()
  const session = useSession()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setError(null)
      setCode('')
    }
  }, [open])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await auth.sendCode(email.trim())
      setStep('code')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the code')
    } finally {
      setBusy(false)
    }
  }

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await auth.verify(email.trim(), code)
      toast.success('Signed in', { description: 'Your rides are now linked to your account.' })
      setStep('email')
      accountSheet.close()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => (o ? accountSheet.open() : accountSheet.close())}
      title={session ? 'Your account' : 'Sign in'}
      description={session ? undefined : 'Optional. Sign in to keep your rides and reports together on any phone, and to delete them all in one tap.'}
    >
      <div className="flex flex-col gap-4 pt-2">
        {session ? (
          <>
            <p className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm">
              <ShieldCheck className="size-5 shrink-0 text-safe" aria-hidden="true" />
              <span>
                Signed in as <b>{session.email}</b>. Your rides are linked to this account on any phone.
              </span>
            </p>
            <Link href="/privacy" onClick={() => accountSheet.close()} className={btn.secondary}>
              Privacy and your data
            </Link>
            <button
              type="button"
              className={btn.ghost}
              onClick={() => {
                auth.signOut()
                accountSheet.close()
                toast('Signed out')
              }}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </button>
          </>
        ) : step === 'email' ? (
          <form onSubmit={send} className="flex flex-col gap-3">
            <label htmlFor="acct-email" className="text-sm font-medium">
              Email
            </label>
            <input
              id="acct-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-12 rounded-xl border bg-background px-4 text-base"
            />
            <button type="submit" disabled={busy || !email} className={cn(btn.primary, 'w-full')}>
              <Mail className="size-4" aria-hidden="true" />
              {busy ? 'Sending…' : 'Email me a code'}
            </button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              No password. Your email is used only to sign you in; the map never shows who reported what.{' '}
              <Link href="/privacy" onClick={() => accountSheet.close()} className="underline">
                Privacy
              </Link>
            </p>
          </form>
        ) : (
          <form onSubmit={verify} className="flex flex-col gap-3">
            <label htmlFor="acct-code" className="text-sm font-medium">
              {`Code sent to ${email}`}
            </label>
            <input
              id="acct-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={10}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="6-digit code"
              className="h-12 rounded-xl border bg-background px-4 text-center text-2xl tracking-[0.4em]"
            />
            <button type="submit" disabled={busy || code.length < 6} className={cn(btn.primary, 'w-full')}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <button type="button" className={btn.ghost} onClick={() => setStep('email')}>
              Use another email or send again
            </button>
            <p className="text-xs text-muted-foreground">Not there? Check spam. The code works for a few minutes.</p>
          </form>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  )
}
