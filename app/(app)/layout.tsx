import { AppProvider } from '@/components/providers/app-provider'
import { DetectionsSync } from '@/components/providers/detections-sync'
import { MotionProvider } from '@/components/providers/motion-provider'
import { RideProvider } from '@/components/providers/ride-provider'
import { AppShell } from '@/components/shell/app-shell'
import { ServiceWorker } from '@/components/shell/install-app'
import { AppToaster } from '@/components/shell/app-toaster'
import { SplashScreen, splashSeenScript } from '@/components/shell/splash-screen'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <script dangerouslySetInnerHTML={{ __html: splashSeenScript }} />
      <SplashScreen />
      <AppProvider>
        <DetectionsSync />
        <ServiceWorker />
        <RideProvider>
          <AppShell>{children}</AppShell>
          <AppToaster />
        </RideProvider>
      </AppProvider>
    </MotionProvider>
  )
}
