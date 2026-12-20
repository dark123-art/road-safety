import { haversineM } from './geo'

interface Locality {
  name: string
  road: string
  lat: number
  lon: number
}

const LOCALITIES: Locality[] = [
  { name: 'Teynampet', road: 'Cathedral Rd', lat: 13.046, lon: 80.252 },
  { name: 'Mylapore', road: 'Luz Church Rd', lat: 13.0336, lon: 80.268 },
  { name: 'Mandaveli', road: 'RK Mutt Rd', lat: 13.024, lon: 80.262 },
  { name: 'Adyar', road: 'LB Rd', lat: 13.0067, lon: 80.257 },
  { name: 'Thiruvanmiyur', road: 'ECR', lat: 12.983, lon: 80.2594 },
  { name: 'Kottivakkam', road: 'ECR', lat: 12.968, lon: 80.259 },
  { name: 'Palavakkam', road: 'ECR', lat: 12.956, lon: 80.257 },
  { name: 'Neelankarai', road: 'ECR', lat: 12.946, lon: 80.258 },
  { name: 'Injambakkam', road: 'ECR', lat: 12.915, lon: 80.25 },
  { name: 'Sholinganallur', road: 'Link Rd', lat: 12.902, lon: 80.237 },
  { name: 'Sholinganallur Jn', road: 'OMR', lat: 12.903, lon: 80.2275 },
  { name: 'Karapakkam', road: 'OMR', lat: 12.918, lon: 80.2295 },
  { name: 'Thoraipakkam', road: 'OMR', lat: 12.938, lon: 80.234 },
  { name: 'Perungudi', road: 'OMR', lat: 12.96, lon: 80.241 },
  { name: 'Taramani', road: 'OMR', lat: 12.98, lon: 80.246 },
  { name: 'Madhya Kailash', road: 'Sardar Patel Rd', lat: 12.996, lon: 80.245 },
  { name: 'Kotturpuram', road: 'Sardar Patel Rd', lat: 13.008, lon: 80.235 },
  { name: 'Guindy', road: 'Sardar Patel Rd', lat: 13.011, lon: 80.224 },
]

export function nearestPlace(lat: number, lon: number): string {
  let best = LOCALITIES[0]
  let bestD = Infinity
  for (const l of LOCALITIES) {
    const d = haversineM(lat, lon, l.lat, l.lon)
    if (d < bestD) {
      bestD = d
      best = l
    }
  }
  return `${best.name}, ${best.road}`
}
