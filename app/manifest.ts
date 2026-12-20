import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'RoadSense',
    short_name: 'RoadSense',
    description: 'Pothole warnings for riders, a fix list for road officers.',
    start_url: '/ride',
    display: 'standalone',
    background_color: '#100e0d',
    theme_color: '#100e0d',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  }
}
