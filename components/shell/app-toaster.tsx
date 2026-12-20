'use client'

import { useTheme } from 'next-themes'
import { Toaster } from 'sonner'

export function AppToaster() {
  const { resolvedTheme } = useTheme()
  return (
    <Toaster
      theme={resolvedTheme === 'light' ? 'light' : 'dark'}
      position="top-center"
      offset={72}
      toastOptions={{
        style: {
          background: 'var(--popover)',
          color: 'var(--popover-foreground)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          fontSize: '14px',
        },
      }}
    />
  )
}
