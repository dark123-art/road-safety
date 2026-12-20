import { Bike, ClipboardList, FileText, Map, MoveHorizontal } from 'lucide-react'

export const NAV_ITEMS = [
  { href: '/ride', label: 'Ride', icon: Bike },
  { href: '/overtake', label: 'Overtake', icon: MoveHorizontal },
  { href: '/map', label: 'Map', icon: Map },
  { href: '/fixes', label: 'Fix list', icon: ClipboardList },
  { href: '/report', label: 'Report', icon: FileText },
] as const
