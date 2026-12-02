import {
  CROSSING_Y,
  JUNCTION_PT,
  SIGNAL_STOP_Y,
  STATIONS,
  WORLD_H,
  WORLD_W,
} from './track-layout'
import type { ParticlesFX } from './particles-fx'
import type { SignalmanAvatar } from './signalman-avatar'
import type { TrackLayout } from './track-layout'
import type { Train2D } from './train-2d'
import type {
  BranchName,
  Point2D,
  SegmentName,
  SignalState,
  SwitchDirection,
  TelegraphItem,
} from './types'

const PIXEL_DIV = 3
const PIXEL_W = Math.round(WORLD_W / PIXEL_DIV)
const PIXEL_H = Math.round(WORLD_H / PIXEL_DIV)

const TREES: ReadonlyArray<readonly [number, number, number]> = [
  [120, 120, 24],
  [175, 168, 18],
  [95, 240, 21],
  [190, 292, 16],
  [1045, 130, 24],
  [1100, 190, 18],
  [1010, 255, 16],
  [1120, 310, 21],
  [110, 560, 18],
  [150, 690, 22],
  [1070, 580, 20],
  [1050, 690, 22],
  [445, 155, 16],
  [755, 155, 16],
]

const GRASS_FLECKS = Array.from({ length: 48 }, (_, i) => ({
  x: ((i * 197 + 43) % (WORLD_W - 60)) + 30,
  y: ((i * 131 + 29) % (WORLD_H - 60)) + 30,
  light: i % 2 === 0,
}))

interface ViewportMetrics {
  dpr: number
  width: number
  height: number
  scale: number
  offsetX: number
  offsetY: number
}

export interface RenderFrameState {
  time: number
  switchDirection: SwitchDirection
  signalState: SignalState
  trains: Train2D[]
  telegraphs: TelegraphItem[]
  signalman: SignalmanAvatar
  fx: ParticlesFX
  crossingActive: boolean
  gateProgress: number
  stationFlash: Record<BranchName, number>
  dangerPairs: Array<[Train2D, Train2D]>
}

/**
 * Two-pass Pixel-Art Canvas 2D Renderer:
 * Pass 1: Renders the world onto a 400x253 offscreen pixel buffer (nearest-neighbor).
 * Pass 2: Blits crisp pixel buffer + sharp pixel-font labels and popups on top.
 */
export class Renderer2D {
  private readonly container: HTMLElement
  private readonly layout: TrackLayout
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly pixelCanvas: HTMLCanvasElement
  private readonly pctx: CanvasRenderingContext2D
  private readonly onResize: () => void
  private view: ViewportMetrics = {
    dpr: 1,
    width: WORLD_W,
    height: WORLD_H,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  }

  constructor(container: HTMLElement, layout: TrackLayout) {
    this.container = container
    this.layout = layout

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'game-canvas-2d'
    this.canvas.style.display = 'block'
    this.canvas.style.imageRendering = 'pixelated'
    container.innerHTML = ''
    container.appendChild(this.canvas)

    const ctx = this.canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Failed to initialize 2D canvas context')
    }
    this.ctx = ctx

    this.pixelCanvas = document.createElement('canvas')
    this.pixelCanvas.width = PIXEL_W
    this.pixelCanvas.height = PIXEL_H

    const pctx = this.pixelCanvas.getContext('2d')
    if (!pctx) {
      throw new Error('Failed to initialize offscreen 2D pixel canvas context')
    }
    this.pctx = pctx
    this.pctx.imageSmoothingEnabled = false

    this.onResize = () => {
      this._resize()
    }
    window.addEventListener('resize', this.onResize)
    this._resize()
  }

  private _resize(): void {
    const w = this.container.clientWidth || window.innerWidth
    const h = this.container.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.canvas.style.width = `${w}px`
    this.canvas.style.height = `${h}px`

    const scale = Math.min(w / WORLD_W, h / WORLD_H)
    this.view = {
      dpr,
      width: w,
      height: h,
      scale,
      offsetX: Math.round((w - WORLD_W * scale) * 0.5),
      offsetY: Math.round((h - WORLD_H * scale) * 0.5),
    }
  }

  render(state: RenderFrameState): void {
    const { ctx, pctx, view } = this
    const {
      time,
      switchDirection,
      signalState,
      trains,
      telegraphs,
      signalman,
      fx,
      crossingActive,
      gateProgress,
      stationFlash,
      dangerPairs,
    } = state

    // PASS 1: Low-res pixel art buffer
    pctx.save()
    pctx.setTransform(1 / PIXEL_DIV, 0, 0, 1 / PIXEL_DIV, 0, 0)
    pctx.imageSmoothingEnabled = false

    this._drawEnvironment(pctx, time)
    this._drawTracks(pctx, switchDirection)
    this._drawStations(pctx, stationFlash)
    this._drawSignalPost(pctx, signalState)
    this._drawJunctionArrow(pctx, switchDirection)
    this._drawCrossingGates(pctx, time, crossingActive, gateProgress)
    signalman.draw(pctx, { switchDirection, signalState, time })

    for (const [a, b] of dangerPairs) {
      this._drawDangerLine(pctx, a.head, b.head, time)
    }

    for (const train of trains) {
      this._drawTrain(pctx, train, time)
    }

    fx.drawParticles(pctx)
    pctx.restore()

    // PASS 2: Crisp nearest-neighbor blit + sharp pixel typography
    ctx.save()
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
    ctx.imageSmoothingEnabled = false

    ctx.fillStyle = '#0f231c'
    ctx.fillRect(0, 0, view.width, view.height)

    const shake = fx.getShakeOffset()
    const ox = Math.round(view.offsetX + shake.x * view.scale)
    const oy = Math.round(view.offsetY + shake.y * view.scale)
    const dw = Math.round(WORLD_W * view.scale)
    const dh = Math.round(WORLD_H * view.scale)

    ctx.drawImage(this.pixelCanvas, 0, 0, PIXEL_W, PIXEL_H, ox, oy, dw, dh)

    ctx.translate(ox, oy)
    ctx.scale(view.scale, view.scale)

    this._drawStationLabels(ctx)
    this._drawSignalLabel(ctx, signalState)
    signalman.drawSprite(ctx, { switchDirection, signalState, time })
    signalman.drawCommandBadge(ctx)

    for (const [a, b] of dangerPairs) {
      this._drawDangerIcon(ctx, a.head, b.head)
    }

    for (const train of trains) {
      if (train.kind !== 'CROSS') {
        this._drawTrainBadge(ctx, train)
      }
    }

    fx.drawPopups(ctx)

    for (const tg of telegraphs) {
      this._drawTelegraph(ctx, tg, time)
    }

    ctx.restore()
  }

  private _drawEnvironment(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.fillStyle = '#1b3b2f'
    ctx.fillRect(0, 0, WORLD_W, WORLD_H)

    ctx.fillStyle = '#214739'
    ctx.fillRect(30, 75, 360, 240)
    ctx.fillRect(790, 95, 360, 230)
    ctx.fillRect(360, 480, 480, 240)

    for (const g of GRASS_FLECKS) {
      ctx.fillStyle = g.light ? '#2a5a47' : '#163228'
      ctx.fillRect(g.x, g.y, 9, 3)
      ctx.fillRect(g.x + 3, g.y - 3, 3, 3)
    }

    ctx.save()
    ctx.beginPath()
    ctx.moveTo(815, 780)
    ctx.bezierCurveTo(860, 660, 1040, 630, 1220, 520)
    ctx.lineWidth = 64
    ctx.strokeStyle = '#0e4c68'
    ctx.lineCap = 'butt'
    ctx.stroke()

    ctx.lineWidth = 44
    ctx.strokeStyle = '#0284c7'
    ctx.stroke()

    ctx.setLineDash([15, 27])
    ctx.lineDashOffset = -Math.floor(time * 8) * 6
    ctx.lineWidth = 6
    ctx.strokeStyle = '#7dd3fc'
    ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()

    for (const [x, y, r] of TREES) {
      ctx.fillStyle = '#0f231c'
      ctx.fillRect(x - r + 3, y + 6, r * 2, r)
      ctx.fillStyle = '#78350f'
      ctx.fillRect(x - 3, y + r * 0.4, 6, 12)
      ctx.fillStyle = '#14532d'
      ctx.fillRect(x - r, y - r * 0.2, r * 2, r * 0.9)
      ctx.fillStyle = '#166534'
      ctx.fillRect(x - r * 0.72, y - r * 0.75, r * 1.44, r * 0.75)
      ctx.fillStyle = '#22c55e'
      ctx.fillRect(x - r * 0.38, y - r * 1.15, r * 0.76, r * 0.5)
    }
  }

  private _drawTracks(
    ctx: CanvasRenderingContext2D,
    switchDirection: SwitchDirection,
  ): void {
    const allSegments: SegmentName[] = ['CROSS_EW', 'LEFT', 'RIGHT', 'MAIN']

    for (const name of allSegments) {
      this._strokeSegment(ctx, name, 42, '#334155')
      this._strokeSegment(ctx, name, 34, '#475569')
    }

    const activeColor = switchDirection === 'LEFT' ? '#0ea5e9' : '#d97706'
    ctx.save()
    ctx.globalAlpha = 0.38
    this._strokeSegment(ctx, 'MAIN', 38, activeColor)
    this._strokeSegment(ctx, switchDirection, 38, activeColor)
    ctx.restore()

    for (const name of allSegments) {
      const len = this.layout.getLength(name)
      ctx.strokeStyle = '#784824'
      ctx.lineWidth = 6
      ctx.lineCap = 'butt'
      ctx.beginPath()
      for (let d = 6; d < len; d += 18) {
        const pt = this.layout.sample(name, d)
        const nx = -Math.sin(pt.angle) * 14
        const ny = Math.cos(pt.angle) * 14
        ctx.moveTo(pt.x - nx, pt.y - ny)
        ctx.lineTo(pt.x + nx, pt.y + ny)
      }
      ctx.stroke()
    }

    for (const name of allSegments) {
      this._strokeRails(ctx, name, 9.5, '#cbd5e1', 3.5)
    }

    const railTint = switchDirection === 'LEFT' ? '#7dd3fc' : '#fde047'
    this._strokeRails(ctx, switchDirection, 9.5, railTint, 3.0)

    ctx.fillStyle = '#facc15'
    ctx.fillRect(573, SIGNAL_STOP_Y - 6, 54, 12)
    ctx.fillStyle = '#0f172a'
    for (let sx = 579; sx < 621; sx += 12) {
      ctx.fillRect(sx, SIGNAL_STOP_Y - 6, 6, 12)
    }
  }

  private _strokeSegment(
    ctx: CanvasRenderingContext2D,
    name: SegmentName,
    width: number,
    color: string,
  ): void {
    const { lut } = this.layout.segments[name]
    ctx.beginPath()
    lut.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    })
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'miter'
    ctx.stroke()
  }

  private _strokeRails(
    ctx: CanvasRenderingContext2D,
    name: SegmentName,
    halfGauge: number,
    color: string,
    lineWidth: number,
  ): void {
    const { lut } = this.layout.segments[name]
    for (const side of [-1, 1] as const) {
      ctx.beginPath()
      for (let i = 0; i < lut.length; i += 1) {
        const cur = lut[i]
        const next = lut[Math.min(lut.length - 1, i + 1)]
        const prev = lut[Math.max(0, i - 1)]
        const ang = Math.atan2(next.y - prev.y, next.x - prev.x)
        const rx = cur.x - Math.sin(ang) * halfGauge * side
        const ry = cur.y + Math.cos(ang) * halfGauge * side
        if (i === 0) ctx.moveTo(rx, ry)
        else ctx.lineTo(rx, ry)
      }
      ctx.strokeStyle = color
      ctx.lineWidth = lineWidth
      ctx.stroke()
    }
  }

  private _drawStations(
    ctx: CanvasRenderingContext2D,
    stationFlash: Record<BranchName, number>,
  ): void {
    for (const key of ['LEFT', 'RIGHT'] as const) {
      const st = STATIONS[key]
      const isLeft = key === 'LEFT'
      const px = isLeft ? st.x - 99 : st.x + 33
      const flash = stationFlash[key]

      ctx.fillStyle = 'rgba(2, 6, 23, 0.42)'
      ctx.fillRect(px + 6, st.y - 63, 66, 136)

      ctx.fillStyle = flash > 0 ? '#ffffff' : '#334155'
      ctx.fillRect(px, st.y - 69, 66, 138)

      ctx.fillStyle = st.color
      ctx.fillRect(px + 6, st.y - 60, 54, 120)

      ctx.fillStyle = st.dark
      ctx.fillRect(px + 27, st.y - 57, 12, 114)
      for (let ry = st.y - 48; ry < st.y + 54; ry += 18) {
        ctx.fillRect(px + 6, ry, 54, 3)
      }
    }
  }

  private _drawStationLabels(ctx: CanvasRenderingContext2D): void {
    ctx.save()
    ctx.font = '10px "Press Start 2P", monospace'
    ctx.textAlign = 'center'
    for (const key of ['LEFT', 'RIGHT'] as const) {
      const st = STATIONS[key]
      const labelX = key === 'LEFT' ? st.x - 102 : st.x + 102
      ctx.fillStyle = '#020617'
      ctx.fillText(st.label, labelX + 2, st.y + 92)
      ctx.fillStyle = st.color
      ctx.fillText(st.label, labelX, st.y + 90)
    }
    ctx.restore()
  }

  private _drawSignalPost(
    ctx: CanvasRenderingContext2D,
    signalState: SignalState,
  ): void {
    const isStop = signalState === 'STOP'
    const x = 669
    const y = SIGNAL_STOP_Y

    ctx.fillStyle = 'rgba(2, 6, 23, 0.4)'
    ctx.fillRect(x - 15, y - 33, 36, 75)
    ctx.fillStyle = isStop ? '#ef4444' : '#22c55e'
    ctx.fillRect(x - 21, y - 42, 42, 84)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 15, y - 36, 30, 72)

    ctx.fillStyle = isStop ? '#ef4444' : '#450a0a'
    ctx.fillRect(x - 9, y - 27, 18, 18)
    if (isStop) {
      ctx.fillStyle = '#fca5a5'
      ctx.fillRect(x - 6, y - 24, 6, 6)
    }

    ctx.fillStyle = isStop ? '#052e16' : '#22c55e'
    ctx.fillRect(x - 9, y + 9, 18, 18)
    if (!isStop) {
      ctx.fillStyle = '#bbf7d0'
      ctx.fillRect(x - 6, y + 12, 6, 6)
    }
  }

  private _drawSignalLabel(
    ctx: CanvasRenderingContext2D,
    signalState: SignalState,
  ): void {
    const isStop = signalState === 'STOP'
    ctx.save()
    ctx.font = '10px "Press Start 2P", monospace'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#020617'
    ctx.fillText(isStop ? 'STOP' : 'JALAN', 698, SIGNAL_STOP_Y + 2)
    ctx.fillStyle = isStop ? '#fca5a5' : '#86efac'
    ctx.fillText(isStop ? 'STOP' : 'JALAN', 696, SIGNAL_STOP_Y)
    ctx.restore()
  }

  private _drawJunctionArrow(
    ctx: CanvasRenderingContext2D,
    switchDirection: SwitchDirection,
  ): void {
    const isLeft = switchDirection === 'LEFT'
    const color = isLeft ? '#38bdf8' : '#f59e0b'

    ctx.save()
    ctx.translate(JUNCTION_PT.x, JUNCTION_PT.y + 12)

    ctx.fillStyle = color
    ctx.fillRect(-24, -24, 48, 48)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(-18, -18, 36, 36)

    ctx.rotate(isLeft ? Math.PI * 0.72 : Math.PI * 0.28)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(13, 0)
    ctx.lineTo(-9, -10)
    ctx.lineTo(-9, 10)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  private _drawCrossingGates(
    ctx: CanvasRenderingContext2D,
    time: number,
    crossingActive: boolean,
    gateProgress: number,
  ): void {
    const blink = crossingActive && Math.sin(time * 16) > 0
    for (const key of ['LEFT', 'RIGHT'] as const) {
      const pt = this.layout.crossingPoints[key]
      const postX = key === 'LEFT' ? pt.x - 42 : pt.x + 42
      const postY = CROSSING_Y - 36

      ctx.save()
      ctx.translate(postX, postY)
      const closedAngle = key === 'LEFT' ? 0.12 : Math.PI - 0.12
      const openAngle = key === 'LEFT' ? -1.15 : Math.PI + 1.15
      const ang = openAngle + (closedAngle - openAngle) * gateProgress

      ctx.save()
      ctx.rotate(ang)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, -4, 72, 9)
      ctx.fillStyle = '#ef4444'
      for (let gx = 9; gx < 66; gx += 18) {
        ctx.fillRect(gx, -4, 9, 9)
      }
      ctx.restore()

      ctx.fillStyle = '#0f172a'
      ctx.fillRect(-12, -12, 24, 24)
      ctx.fillStyle = blink ? '#ef4444' : '#450a0a'
      ctx.fillRect(-6, -6, 12, 12)
      ctx.restore()
    }
  }

  private _drawTrain(
    ctx: CanvasRenderingContext2D,
    train: Train2D,
    time: number,
  ): void {
    for (let i = train.cars.length - 1; i >= 0; i -= 1) {
      const car = train.cars[i]
      const isHead = i === 0
      const w = isHead ? 42 : 36
      const h = isHead ? 24 : 21

      ctx.save()
      ctx.translate(car.x, car.y)
      ctx.rotate(car.angle)

      ctx.fillStyle = 'rgba(2, 6, 23, 0.45)'
      ctx.fillRect(-w / 2 + 3, -h / 2 + 6, w, h)

      if (isHead) {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.28)'
        ctx.fillRect(w / 2, -9, 27, 18)
        ctx.fillStyle = 'rgba(254, 240, 138, 0.14)'
        ctx.fillRect(w / 2 + 27, -15, 24, 30)
      }

      ctx.fillStyle = '#0f172a'
      ctx.fillRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6)
      ctx.fillStyle = train.palette.body
      ctx.fillRect(-w / 2, -h / 2, w, h)

      ctx.fillStyle = isHead ? train.palette.roof : train.palette.stripe
      ctx.fillRect(-w / 2 + 6, -h / 2 + 4, w - 15, h - 8)

      if (isHead) {
        ctx.fillStyle = '#0f172a'
        ctx.fillRect(w / 2 - 9, -h / 2 + 4, 6, h - 8)
        ctx.fillStyle = '#fef08a'
        ctx.fillRect(w / 2 - 3, -6, 3, 12)
      }
      ctx.restore()
    }

    if (train.waitingAtSignal && train.waitTime > 0.2) {
      const ratio = Math.min(1, train.waitTime / train.maxWaitPatience)
      const { x, y } = train.head
      const pulse = ratio > 0.7 && Math.sin(time * 18) > 0 ? -3 : 0

      ctx.fillStyle = '#0f172a'
      ctx.fillRect(x - 24, y - 36 + pulse, 48, 12)
      ctx.fillStyle = ratio > 0.72 ? '#ef4444' : '#facc15'
      ctx.fillRect(
        x - 21,
        y - 33 + pulse,
        Math.max(6, Math.round(42 * ratio)),
        6,
      )
    }
  }

  private _drawTrainBadge(ctx: CanvasRenderingContext2D, train: Train2D): void {
    const car = train.head
    ctx.save()
    ctx.font = '10px "Press Start 2P", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#0f172a'
    const icon = train.express ? '!' : train.kind === 'BLUE' ? '<' : '>'
    ctx.fillText(icon, Math.round(car.x), Math.round(car.y))
    ctx.restore()
  }

  private _drawDangerLine(
    ctx: CanvasRenderingContext2D,
    a: Point2D,
    b: Point2D,
    time: number,
  ): void {
    if (Math.sin(time * 24) < -0.2) return
    ctx.save()
    ctx.strokeStyle = '#ef4444'
    ctx.lineWidth = 6
    ctx.setLineDash([9, 9])
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()
  }

  private _drawDangerIcon(
    ctx: CanvasRenderingContext2D,
    a: Point2D,
    b: Point2D,
  ): void {
    const mx = Math.round((a.x + b.x) * 0.5)
    const my = Math.round((a.y + b.y) * 0.5)
    ctx.save()
    ctx.fillStyle = '#020617'
    ctx.fillRect(mx - 12, my - 12, 28, 28)
    ctx.fillStyle = '#ef4444'
    ctx.fillRect(mx - 14, my - 14, 28, 28)
    ctx.fillStyle = '#ffffff'
    ctx.font = '12px "Press Start 2P", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('!', mx, my + 1)
    ctx.restore()
  }

  private _drawTelegraph(
    ctx: CanvasRenderingContext2D,
    tg: TelegraphItem,
    time: number,
  ): void {
    const progress = 1 - Math.max(0, tg.remaining / tg.duration)
    const bob = Math.sin(time * 14) > 0 ? 0 : -3

    let x = 600
    let y = 54 + bob
    let label = tg.kind === 'BLUE' ? '< BIRU' : 'KUNING >'
    let color = tg.kind === 'BLUE' ? '#0284c7' : '#d97706'

    if (tg.kind === 'CROSS') {
      x = tg.initialSegment === 'CROSS_EW' ? WORLD_W - 84 : 84
      y = CROSSING_Y - 58 + bob
      label = tg.initialSegment === 'CROSS_EW' ? '< LINTAS' : 'LINTAS >'
      color = '#dc2626'
    } else if (tg.express) {
      label = tg.kind === 'BLUE' ? 'FAST <' : 'FAST >'
    }

    const w = 136
    const h = 42
    const left = Math.round(x - w / 2)
    const top = Math.round(y - h / 2)

    ctx.save()
    ctx.fillStyle = 'rgba(2, 6, 23, 0.42)'
    ctx.fillRect(left + 4, top + 4, w, h)

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(left, top, w, h)

    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(left + 6, top + h - 9, w - 12, 5)
    ctx.fillStyle = color
    ctx.fillRect(left + 6, top + h - 9, Math.round((w - 12) * progress), 5)

    ctx.font = '10px "Press Start 2P", monospace'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#0f172a'
    ctx.fillText(`${Math.ceil(tg.remaining)}`, left + 10, top + 17)

    ctx.font = '10px "Silkscreen", monospace'
    ctx.fillStyle = color
    ctx.fillText(label, left + 30, top + 17)
    ctx.restore()
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize)
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas)
    }
  }
}
