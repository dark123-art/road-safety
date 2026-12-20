import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/ride',
    name: 'RoadSense',
    short_name: 'RoadSense',
    description: 'Pothole warnings for riders, a fix list for road officers.',
    start_url: '/ride',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#100e0d',
    theme_color: '#100e0d',
    categories: ['navigation', 'travel', 'utilities'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    shortcuts: [
      { name: 'Start a ride', url: '/ride', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Detections', url: '/detections', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  }
}
