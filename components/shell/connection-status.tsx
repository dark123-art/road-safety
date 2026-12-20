'use client'

import { CloudUpload, Wifi, WifiOff } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useApp } from '@/components/providers/app-provider'
import { HAZARD_META } from '@/lib/hazard-meta'
import { cn } from '@/lib/utils'

export function ConnectionStatus() {
  const { online, outboxItems, flushOutbox } = useApp()
  const [open, setOpen] = useState(false)
  const count = outboxItems.length

  return (
    <div className="relative flex items-center gap-1">
      <span
        className={cn(
          'flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium',
          online ? 'bg-safe/12 text-safe' : 'bg-caution/15 text-caution',
        )}
        role="status"
      >
        {online ? <Wifi className="size-3.5" aria-hidden="true" /> : <WifiOff className="size-3.5" aria-hidden="true" />}
        <span className="sr-only sm:not-sr-only">{online ? 'Online' : 'Offline'}</span>
      </span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Outbox: ${count} ${count === 1 ? 'report' : 'reports'} waiting`}
        className="relative flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <CloudUpload className="size-5" aria-hidden="true" />
        <AnimatePresence>
          {count > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="absolute right-1 top-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground"
            >
              {count}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="absolute right-0 top-12 z-50 w-72 rounded-xl border bg-popover p-4 text-popover-foreground shadow-float"
          >
            <p className="text-sm font-semibold">Outbox</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {count === 0
                ? 'Everything is sent. Reports wait here when you have no signal.'
                : `${count} waiting to send${online ? '.' : ' when you are back online.'}`}
            </p>
            {count > 0 && (
              <ul className="mt-3 flex max-h-40 flex-col gap-1.5 overflow-auto text-sm">
                {outboxItems.map((item) => (
                  <li key={item.id} className="flex justify-between gap-2 rounded-md bg-muted px-2.5 py-1.5">
                    <span>{item.kind === 'report' ? HAZARD_META[item.payload.type].label : 'Clean pass'}</span>
                    <span className="text-muted-foreground">
                      {new Date(item.queuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {count > 0 && online && (
              <button
                type="button"
                onClick={() => {
                  void flushOutbox()
                  setOpen(false)
                }}
                className="mt-3 h-11 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground"
              >
                Send now
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
