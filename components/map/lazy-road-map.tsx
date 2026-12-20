'use client'

import dynamic from 'next/dynamic'
import { Skeleton } from '@/components/rs/states'

/** Leaflet needs `window`, so the map only loads in the browser. */
export const LazyRoadMap = dynamic(() => import('./road-map').then((m) => m.RoadMap), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
})
