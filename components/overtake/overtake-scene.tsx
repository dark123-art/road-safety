'use client'

import { useTheme } from 'next-themes'
import { useEffect, useRef } from 'react'
import { OVERTAKE } from '@/lib/config'
import type { OvertakeInputs, OvertakeVerdict } from '@/lib/types'

interface Palette {
  road: string
  lane: string
  edge: string
  rider: string
  ahead: string
  oncoming: string
  text: string
  muted: string
  danger: string
  safe: string
  font: string
}

function readPalette(el: HTMLElement): Palette {
  const css = getComputedStyle(el)
  const v = (name: string) => css.getPropertyValue(name).trim() || '#888'
  return {
    road: v('--muted'),
    lane: v('--muted-foreground'),
    edge: v('--border'),
    rider: v('--primary'),
    ahead: v('--muted-foreground'),
    oncoming: v('--foreground'),
    text: v('--foreground'),
    muted: v('--muted-foreground'),
    danger: v('--danger'),
    safe: v('--safe'),
    font: css.fontFamily,
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const kmhToMs = (k: number) => k / 3.6

/**
 * Top-down replay of one overtake in the median case. Traffic keeps left, so you ride the top lane
 * and pull into the bottom (oncoming) lane to pass. Loops while visible; holds still for reduced motion.
 */
export function OvertakeScene({ inputs, verdict }: { inputs: OvertakeInputs; verdict: OvertakeVerdict }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { resolvedTheme } = useTheme()
  const state = useRef({ inputs, verdict })
  state.current = { inputs, verdict }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let palette = readPalette(canvas)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let start = performance.now()
    let visible = true

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const { width, height } = canvas.getBoundingClientRect()
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible) raf = requestAnimationFrame(frame)
    })
    io.observe(canvas)
    palette = readPalette(canvas)

    function frame(now: number) {
      if (!ctx || !canvas) return
      const { inputs: inp, verdict: v } = state.current
      const W = canvas.clientWidth
      const H = canvas.clientHeight
      const v1 = kmhToMs(inp.riderKmh)
      const v2 = kmhToMs(inp.aheadKmh)
      const v3 = kmhToMs(inp.oncomingKmh)
      const riderLen = OVERTAKE.riderLengthM
      const vehLen = OVERTAKE.vehicleLengthM[inp.vehicle]
      const T = v.feasible && Number.isFinite(v.passTimeS) ? v.passTimeS : 4
      const meetT = (inp.sightM - riderLen) / (v1 + v3)
      const conflict = v.feasible && meetT < T * 0.9
      const endT = conflict ? meetT : T

      const playS = Math.min(6, Math.max(3, T * 0.55))
      const holdS = 1.4
      const elapsed = (now - start) / 1000
      const loop = elapsed % (playS + holdS)
      const t = reduce ? endT * 0.55 : Math.min(endT, (loop / playS) * T)
      const flash = conflict && t >= endT - 0.001

      // World window: a little behind the rider to a little past the sight limit.
      const minX = -25
      const maxX = Math.max(inp.sightM, v.feasible ? v.needsM : 0) + 30
      const sx = (x: number) => ((x - minX) / (maxX - minX)) * W
      const scale = W / (maxX - minX)

      const roadTop = H * 0.2
      const roadH = H * 0.52
      const laneH = roadH / 2
      const ownY = roadTop + laneH / 2
      const oppY = roadTop + laneH * 1.5

      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = palette.road
      ctx.beginPath()
      ctx.roundRect(0, roadTop, W, roadH, 10)
      ctx.fill()

      ctx.strokeStyle = palette.lane
      ctx.globalAlpha = 0.5
      ctx.lineWidth = 2
      ctx.setLineDash([14, 12])
      ctx.lineDashOffset = reduce ? 0 : -elapsed * 40
      ctx.beginPath()
      ctx.moveTo(0, roadTop + laneH)
      ctx.lineTo(W, roadTop + laneH)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1

      // Sight limit.
      const sightX = sx(inp.sightM)
      ctx.strokeStyle = palette.text
      ctx.globalAlpha = 0.55
      ctx.setLineDash([4, 5])
      ctx.beginPath()
      ctx.moveTo(sightX, roadTop - 8)
      ctx.lineTo(sightX, roadTop + roadH + 8)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1
      ctx.font = `600 12px ${palette.font}`
      ctx.fillStyle = palette.muted
      ctx.textAlign = sightX > W - 70 ? 'right' : 'center'
      ctx.fillText(`You can see ${inp.sightM} m`, Math.min(sightX, W - 4), roadTop - 14)

      // Distance the pass needs.
      if (v.feasible) {
        const needX = sx(v.needsM)
        const y = roadTop + roadH + 20
        ctx.strokeStyle = conflict ? palette.danger : palette.safe
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(sx(0), y)
        ctx.lineTo(Math.min(needX, W - 2), y)
        ctx.stroke()
        ctx.fillStyle = conflict ? palette.danger : palette.safe
        ctx.textAlign = 'left'
        ctx.fillText(`Pass needs ${Math.round(v.needsM)} m`, sx(0), y + 18)
      }

      const vehH = laneH * 0.46
      const drawVehicle = (x: number, len: number, y: number, color: string, label: string, labelAbove: boolean) => {
        const w = Math.max(len * scale, 12)
        const px = sx(x)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.roundRect(px, y - vehH / 2, w, vehH, 5)
        ctx.fill()
        ctx.fillStyle = palette.text
        ctx.font = `600 11px ${palette.font}`
        ctx.textAlign = 'center'
        ctx.fillText(label, px + w / 2, labelAbove ? y - vehH / 2 - 6 : y + vehH / 2 + 14)
      }

      const aheadX = riderLen + inp.gapBeforeM + v2 * t
      const vehicleName = inp.vehicle === 'bus' ? 'Bus' : inp.vehicle === 'car' ? 'Car' : 'Scooter'
      drawVehicle(aheadX, vehLen, ownY, palette.ahead, vehicleName, true)

      const oncomingX = inp.sightM - v3 * t
      drawVehicle(oncomingX, 4.5, oppY, palette.oncoming, 'Oncoming', false)

      const riderX = v.feasible ? v1 * t : Math.min(v1 * t, aheadX - inp.gapBeforeM - riderLen)
      const out = v.feasible ? smooth(Math.min(1, t / (T * 0.18))) : 0
      const back = v.feasible ? smooth(Math.min(1, Math.max(0, (t - T * 0.82) / (T * 0.18)))) : 0
      const lateral = out - back
      const riderY = ownY + (oppY - ownY) * lateral
      drawVehicle(riderX, riderLen, riderY, palette.rider, 'You', lateral < 0.5)

      if (flash) {
        const cx = sx(riderX + riderLen)
        const pulse = reduce ? 1 : 0.6 + 0.4 * Math.sin(elapsed * 12)
        ctx.strokeStyle = palette.danger
        ctx.globalAlpha = pulse
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(cx, oppY, vehH * 1.3, 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = 1
        ctx.fillStyle = palette.danger
        ctx.font = `700 13px ${palette.font}`
        ctx.textAlign = 'center'
        ctx.fillText('Squeezed', cx, roadTop - 14 + (sightX > cx - 60 && sightX < cx + 60 ? -16 : 0))
      }

      if (!v.feasible) {
        ctx.fillStyle = palette.danger
        ctx.font = `600 13px ${palette.font}`
        ctx.textAlign = 'center'
        ctx.fillText('You are not faster than the vehicle ahead', W / 2, roadTop + roadH + 28)
      }

      if (!reduce && visible) raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    const restart = () => {
      start = performance.now()
    }
    canvas.addEventListener('click', restart)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      canvas.removeEventListener('click', restart)
    }
  }, [resolvedTheme])

  // Restart the loop whenever the inputs change so the new pass plays from the start.
  useEffect(() => {
    canvasRef.current?.dispatchEvent(new Event('click'))
  }, [inputs])

  const label = verdict.feasible
    ? `Animation of the pass. It needs ${Math.round(verdict.needsM)} metres and you can see ${inputs.sightM} metres.`
    : 'Animation: you are not faster than the vehicle ahead, so you cannot pass.'

  return <canvas ref={canvasRef} role="img" aria-label={label} className="h-56 w-full cursor-pointer md:h-64" />
}
