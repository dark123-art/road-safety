import type { SignalClip } from '../detector/engine'
import type { PackedClip } from './types'

export function packClip(c: SignalClip): PackedClip {
  return {
    t: c.t.map((x) => Math.round(x * 1000)),
    mag: c.mag.map((x) => Math.round(x * 100)),
    gyro: c.gyro.map((x) => Math.round(x * 100)),
  }
}

export function unpackClip(p: PackedClip): SignalClip {
  return { t: p.t.map((x) => x / 1000), mag: p.mag.map((x) => x / 100), gyro: p.gyro.map((x) => x / 100) }
}
