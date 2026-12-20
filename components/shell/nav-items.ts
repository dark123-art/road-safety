import { Bike, Navigation, PlayCircle, Timer, ClipboardList, FileText, History, Map, MoveHorizontal, SlidersHorizontal } from 'lucide-react'

/** `short` is the label under the icon on phones. Items with mobile: false appear only in the desktop sidebar. */
export const NAV_ITEMS = [
  { href: '/ride', label: 'Ride', short: 'Ride', icon: Bike, mobile: true },
  { href: '/overtake', label: 'Overtake', short: 'Overtake', icon: MoveHorizontal, mobile: true },
  { href: '/map', label: 'Map', short: 'Map', icon: Map, mobile: true },
  { href: '/detections', label: 'Detections', short: 'History', icon: History, mobile: true },
  { href: '/fixes', label: 'Fix list', short: 'Fix list', icon: ClipboardList, mobile: true },
  { href: '/report', label: 'Report', short: 'Report', icon: FileText, mobile: true },
  { href: '/navigate', label: 'Navigate', short: 'Navigate', icon: Navigation, mobile: false },
  { href: '/replay', label: 'Real ride replay', short: 'Replay', icon: PlayCircle, mobile: false },
  { href: '/mark', label: 'Hazard marker', short: 'Marker', icon: Timer, mobile: false },
  { href: '/tune', label: 'Tune detection', short: 'Tune', icon: SlidersHorizontal, mobile: false },
] as const
