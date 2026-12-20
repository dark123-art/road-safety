'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useTheme } from 'next-themes'
import { useSyncExternalStore } from 'react'

const ORDER = ['system', 'dark', 'light'] as const
const LABEL = { system: 'System theme', dark: 'Dark theme', light: 'Light theme' }
const ICON = { system: Monitor, dark: Moon, light: Sun }

const noop = () => () => {}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(noop, () => true, () => false)
  const current = (mounted ? (theme ?? 'system') : 'system') as (typeof ORDER)[number]
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length]
  const Icon = ICON[current]
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      className="flex size-11 items-center justify-center overflow-hidden rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground active:scale-95"
      aria-label={`${LABEL[current]}. Switch to ${LABEL[next].toLowerCase()}`}
      title={LABEL[current]}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={current}
          initial={{ opacity: 0, rotate: -90, scale: 0.5 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 90, scale: 0.5 }}
          className="flex"
        >
          <Icon className="size-5" aria-hidden="true" />
        </motion.span>
      </AnimatePresence>
    </button>
  )
}
