import { cn } from '@/lib/utils'

export function Logo({ className, showWord = true }: { className?: string; showWord?: boolean }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <span className="relative flex size-8 items-center justify-center overflow-hidden rounded-[10px] bg-primary" aria-hidden="true">
        <span className="flex h-5 flex-col items-center justify-between">
          <span className="h-1.5 w-1 rounded-full bg-primary-foreground" />
          <span className="h-1.5 w-1 rounded-full bg-primary-foreground" />
        </span>
        <span className="absolute inset-y-1 left-1.5 w-0.5 rounded-full bg-primary-foreground/70" />
        <span className="absolute inset-y-1 right-1.5 w-0.5 rounded-full bg-primary-foreground/70" />
      </span>
      {showWord && <span className="text-base font-semibold tracking-tight">RoadSense</span>}
    </span>
  )
}
