'use client'

import { WifiOff } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useApp } from '@/components/providers/app-provider'
import { useRideContext } from '@/components/providers/ride-provider'
import { useDemoOn } from '@/lib/demo-data'
import { cn } from '@/lib/utils'
import { AccountButton, AccountSheet } from './account'
import { ConnectionStatus } from './connection-status'
import { InstallAppButton } from './install-app'
import { Logo } from './logo'
import { NAV_ITEMS } from './nav-items'
import { ThemeToggle } from './theme-toggle'

function useActive() {
  const pathname = usePathname()
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`)
}

function Sidebar() {
  const isActive = useActive()
  const ride = useRideContext()
  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-card/40 px-4 py-5 lg:flex">
      <Link href="/ride" className="px-2" aria-label="RoadSense home">
        <Logo />
      </Link>
      <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                active ? 'text-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 rounded-lg bg-accent"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              )}
              <Icon className={cn('relative size-5', active && 'text-primary-ink')} aria-hidden="true" />
              <span className="relative">{label}</span>
              {href === '/ride' && ride.running && (
                <span className="relative ml-auto flex items-center gap-1.5 text-xs text-safe">
                  <span className="size-2 rounded-full bg-safe" aria-hidden="true" />
                  Live
                </span>
              )}
            </Link>
          )
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-3 px-2">
        <p className="text-xs leading-relaxed text-muted-foreground">Real reports from riders. Choose Demo ride to try it with made-up Chennai hazards (shown on your phone only).</p>
        <Link href="/privacy" className="text-xs font-medium text-muted-foreground underline hover:text-foreground">
          Privacy and your data
        </Link>
      </div>
    </aside>
  )
}

function BottomTabs() {
  const isActive = useActive()
  return (
    <nav
      aria-label="Main"
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t bg-background/92 pb-[var(--sab)] backdrop-blur-lg lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg">
        {NAV_ITEMS.filter((i) => i.mobile).map(({ href, short: label, icon: Icon }) => {
          const active = isActive(href)
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-16 flex-col items-center justify-center gap-1 truncate text-[11px] font-medium',
                  active ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="tab-active"
                    className="absolute top-0 h-0.5 w-10 rounded-full bg-primary"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <Icon className={cn('size-5', active && 'text-primary-ink')} aria-hidden="true" />
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function TopBar() {
  const demo = useDemoOn()
  return (
    <header className="no-print sticky top-0 z-30 flex h-[calc(4rem+var(--sat))] items-center pt-[var(--sat)] justify-between gap-3 border-b bg-background/88 px-4 backdrop-blur-lg lg:px-8">
      <Link href="/ride" className="lg:hidden" aria-label="RoadSense home">
        <Logo />
      </Link>
      <span className="hidden text-sm text-muted-foreground lg:block">Road safety for two-wheeler riders</span>
      <div className="flex items-center gap-1">
        {demo && (
          <span className="mr-1 rounded-full bg-primary/18 px-2.5 py-1 text-xs font-semibold text-primary-ink" title="Made-up hazards shown on this phone only">
            Demo
          </span>
        )}
        <InstallAppButton className="mr-1" />
        <ConnectionStatus />
        <AccountButton />
        <ThemeToggle />
      </div>
    </header>
  )
}

function OfflineBanner() {
  const { online, outboxItems } = useApp()
  return (
    <AnimatePresence initial={false}>
      {!online && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="no-print overflow-hidden bg-caution/15 text-caution"
          role="status"
        >
          <p className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium lg:px-8">
            <WifiOff className="size-4 shrink-0" aria-hidden="true" />
            {`No signal. Hazards still detect and save on this phone${outboxItems.length ? ` (${outboxItems.length} waiting)` : ''}.`}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <OfflineBanner />
        <main id="main" className="print-full flex-1 px-4 pb-28 pt-4 md:px-6 md:pt-6 lg:px-10 lg:pb-10 lg:pt-8">
          {children}
        </main>
      </div>
      <BottomTabs />
      <AccountSheet />
    </div>
  )
}
