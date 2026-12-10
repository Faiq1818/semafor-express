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
  GameLabels,
  Point2D,
  SegmentName,
  SignalState,
  SwitchDirection,
  TelegraphItem,
} from './types'

// Higher-density virtual pixel buffer (600x380 -> 2px grid, matching the custom sprite density!)
const PIXEL_DIV = 2
const PIXEL_W = Math.round(WORLD_W / PIXEL_DIV) // 600
const PIXEL_H = Math.round(WORLD_H / PIXEL_DIV) // 380

// Saguaro cacti: [x, y, heightScale, hasFlower]
const CACTI: ReadonlyArray<readonly [number, number, number, boolean]> = [
  [124, 152, 1.15, true],
  [208, 198, 0.9, false],
  [84, 294, 1.05, false],
  [214, 336, 0.85, true],
  [1048, 148, 1.15, true],
  [1124, 214, 0.95, false],
  [992, 274, 0.85, false],
  [1108, 336, 1.05, true],
  [96, 566, 1.0, false],
  [142, 694, 1.1, true],
  [1084, 578, 0.95, false],
  [1054, 696, 1.1, true],
  [448, 162, 0.9, false],
  [752, 162, 0.9, true],
]

// Red-rock sandstone mesas / plateaus in corners (clear of all rails)
const MESAS: ReadonlyArray<readonly [number, number, number, number]> = [
  [24, 32, 152, 68],
  [1020, 28, 156, 70],
  [28, 666, 92, 54],
]

// Small sandstone rocks & dry desert shrubs
const ROCKS: ReadonlyArray<readonly [number, number, number]> = [
  [330, 128, 14],
  [352, 142, 8],
  [846, 134, 14],
  [874, 150, 9],
  [298, 280, 12],
  [898, 286, 12],
  [446, 544, 11],
  [748, 548, 11],
  [396, 688, 14],
  [798, 690, 12],
  [172, 520, 10],
  [1020, 514, 10],
]

// Fine desert sand ripples & pebble flecks (deterministic)
const SAND_DETAILS = Array.from({ length: 92 }, (_, i) => ({
  x: ((i * 197 + 41) % (WORLD_W - 44)) + 22,
  y: ((i * 137 + 31) % (WORLD_H - 44)) + 22,
  kind: i % 3, // 0 = ripple, 1 = light pebble, 2 = dark pebble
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
  labels?: GameLabels
}

/**
 * High-Density Two-Pass Desert Pixel-Art Canvas 2D Renderer:
 * Pass 1: Renders the desert railway world onto a 600x380 offscreen pixel buffer (2px grid)
 *         matching the pixel density of the custom signalman sprites.
 * Pass 2: Blits crisp nearest-neighbor buffer + custom signalman sprite + sharp pixel text.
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

    // PASS 1: High-density 600x380 pixel-art desert world
    pctx.save()
    pctx.setTransform(1 / PIXEL_DIV, 0, 0, 1 / PIXEL_DIV, 0, 0)
    pctx.imageSmoothingEnabled = false

    this._drawDesertEnvironment(pctx, time)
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

    // PASS 2: Crisp nearest-neighbor blit + sharp sprite & pixel typography
    ctx.save()
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
    ctx.imageSmoothingEnabled = false

    ctx.fillStyle = '#6e472b'
    ctx.fillRect(0, 0, view.width, view.height)

    const shake = fx.getShakeOffset()
    const ox = Math.round(view.offsetX + shake.x * view.scale)
    const oy = Math.round(view.offsetY + shake.y * view.scale)
    const dw = Math.round(WORLD_W * view.scale)
    const dh = Math.round(WORLD_H * view.scale)

    ctx.drawImage(this.pixelCanvas, 0, 0, PIXEL_W, PIXEL_H, ox, oy, dw, dh)

    ctx.translate(ox, oy)
    ctx.scale(view.scale, view.scale)

    this._drawStationLabels(ctx, state.labels)
    this._drawSignalLabel(ctx, signalState, state.labels)
    signalman.drawSprite(ctx, { switchDirection, signalState, time })
    signalman.drawCommandBadge(ctx, state.labels?.commandBadges)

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
      this._drawTelegraph(ctx, tg, time, state.labels)
    }

    ctx.restore()
  }

  private _drawDesertEnvironment(
    ctx: CanvasRenderingContext2D,
    time: number,
  ): void {
    // Base warm desert sandstone
    ctx.fillStyle = '#d4a672'
    ctx.fillRect(0, 0, WORLD_W, WORLD_H)

    // Layered stepped sand dunes (sunlit ridges + warm shadow slopes)
    ctx.fillStyle = '#deb482'
    ctx.fillRect(0, 0, WORLD_W, 180)
    ctx.fillRect(40, 210, 340, 170)
    ctx.fillRect(820, 200, 350, 180)
    ctx.fillRect(360, 490, 480, 240)

    // Stepped dune transition bands (pixel-art horizontal strata)
    ctx.fillStyle = '#c99762'
    ctx.fillRect(0, 178, WORLD_W, 6)
    ctx.fillRect(40, 378, 340, 6)
    ctx.fillRect(820, 378, 350, 6)
    ctx.fillRect(0, 680, WORLD_W, 80)

    // Pixel wind-ripple lines & desert pebbles
    for (const d of SAND_DETAILS) {
      if (d.kind === 0) {
        ctx.fillStyle = '#e7c598'
        ctx.fillRect(d.x, d.y, 18, 2)
        ctx.fillRect(d.x + 6, d.y + 4, 14, 2)
        ctx.fillStyle = '#be8c58'
        ctx.fillRect(d.x + 2, d.y + 2, 16, 2)
      } else if (d.kind === 1) {
        ctx.fillStyle = '#ebd0a8'
        ctx.fillRect(d.x, d.y, 4, 2)
      } else {
        ctx.fillStyle = '#a87544'
        ctx.fillRect(d.x, d.y, 4, 4)
        ctx.fillStyle = '#c4925d'
        ctx.fillRect(d.x, d.y, 2, 2)
      }
    }

    // Desert oasis creek flowing in the lower-right canyon
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(815, 784)
    ctx.bezierCurveTo(860, 662, 1040, 632, 1224, 520)
    ctx.lineWidth = 74
    ctx.strokeStyle = '#9c653b' // canyon rim
    ctx.lineCap = 'butt'
    ctx.stroke()

    ctx.lineWidth = 60
    ctx.strokeStyle = '#754626' // canyon shadow bank
    ctx.stroke()

    ctx.lineWidth = 44
    ctx.strokeStyle = '#0284c7' // oasis water
    ctx.stroke()

    ctx.lineWidth = 28
    ctx.strokeStyle = '#0ea5e9'
    ctx.stroke()

    // Fine 2px pixel water sparkles
    ctx.setLineDash([12, 22])
    ctx.lineDashOffset = -Math.floor(time * 9) * 4
    ctx.lineWidth = 4
    ctx.strokeStyle = '#bae6fd'
    ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()

    // Red-rock sandstone mesas in corners
    for (const [mx, my, mw, mh] of MESAS) {
      this._drawMesa(ctx, mx, my, mw, mh)
    }

    // Detailed sandstone boulders & desert scrub
    for (const [rx, ry, rr] of ROCKS) {
      this._drawRockAndScrub(ctx, rx, ry, rr)
    }

    // Detailed 16-bit outlined saguaro cacti
    for (const [cx, cy, sc, flower] of CACTI) {
      this._drawCactus(ctx, cx, cy, sc, flower)
    }
  }

  private _drawMesa(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    // Ground drop shadow
    ctx.fillStyle = 'rgba(66, 36, 18, 0.34)'
    ctx.fillRect(x + 6, y + 10, w, h)

    // Dark pixel outline
    ctx.fillStyle = '#3d1e12'
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4)

    // Steep terracotta cliff wall
    ctx.fillStyle = '#9a4a2e'
    ctx.fillRect(x, y, w, h)

    // Cliff strata bands
    ctx.fillStyle = '#7a351e'
    ctx.fillRect(x, y + h - 18, w, 18)
    ctx.fillStyle = '#b45c3c'
    ctx.fillRect(x + 4, y + h - 26, w - 8, 6)

    // Sunlit mesa plateau top
    ctx.fillStyle = '#cf7f56'
    ctx.fillRect(x + 8, y + 4, w - 16, h - 28)
    ctx.fillStyle = '#df9a70'
    ctx.fillRect(x + 12, y + 6, w - 28, h - 38)
  }

  private _drawRockAndScrub(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
  ): void {
    // Shadow
    ctx.fillStyle = 'rgba(66, 36, 18, 0.28)'
    ctx.fillRect(x - r + 2, y + 2, r * 2, r)

    // Dark outline + warm sandstone boulder
    ctx.fillStyle = '#3b2416'
    ctx.fillRect(x - r, y - r * 0.6, r * 2, r * 1.2)
    ctx.fillStyle = '#9c6844'
    ctx.fillRect(x - r + 2, y - r * 0.6 + 2, r * 2 - 4, r * 1.2 - 4)
    ctx.fillStyle = '#c48f65'
    ctx.fillRect(x - r + 2, y - r * 0.6 + 2, r * 1.2, r * 0.5)

    // Tiny olive desert shrub tuft beside rock
    ctx.fillStyle = '#3f6212'
    ctx.fillRect(x + r - 2, y, 6, 4)
    ctx.fillStyle = '#65a30d'
    ctx.fillRect(x + r, y - 2, 4, 2)
  }

  private _drawCactus(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    hasFlower: boolean,
  ): void {
    const s = (n: number) => Math.round((n * scale) / 2) * 2

    // Ground shadow
    ctx.fillStyle = 'rgba(66, 36, 18, 0.32)'
    ctx.fillRect(x - s(10), y + s(12), s(28), s(8))

    // Left arm outline + fill
    ctx.fillStyle = '#122618'
    ctx.fillRect(x - s(20), y - s(14), s(12), s(18))
    ctx.fillRect(x - s(16), y - s(2), s(12), s(10))

    // Right arm outline + fill
    ctx.fillRect(x + s(8), y - s(20), s(12), s(18))
    ctx.fillRect(x + s(4), y - s(8), s(12), s(10))

    // Main trunk outline
    ctx.fillRect(x - s(8), y - s(30), s(16), s(48))

    // Green body (trunk + arms)
    ctx.fillStyle = '#2d7a46'
    ctx.fillRect(x - s(6), y - s(28), s(12), s(44))
    ctx.fillRect(x - s(18), y - s(12), s(8), s(14))
    ctx.fillRect(x - s(14), y, s(10), s(6))
    ctx.fillRect(x + s(10), y - s(18), s(8), s(14))
    ctx.fillRect(x + s(4), y - s(6), s(10), s(6))

    // Sunlit left rib highlight
    ctx.fillStyle = '#52a866'
    ctx.fillRect(x - s(4), y - s(26), s(4), s(40))
    ctx.fillRect(x - s(16), y - s(10), s(2), s(10))
    ctx.fillRect(x + s(12), y - s(16), s(2), s(10))

    // Shaded right rib
    ctx.fillStyle = '#1e5731'
    ctx.fillRect(x + s(2), y - s(24), s(4), s(38))

    // Tiny pink/gold desert cactus blossom on top
    if (hasFlower) {
      ctx.fillStyle = '#f43f5e'
      ctx.fillRect(x - s(4), y - s(34), s(8), s(4))
      ctx.fillStyle = '#fde047'
      ctx.fillRect(x - s(2), y - s(34), s(4), s(2))
    }
  }

  private _drawTracks(
    ctx: CanvasRenderingContext2D,
    switchDirection: SwitchDirection,
  ): void {
    const allSegments: SegmentName[] = ['CROSS_EW', 'LEFT', 'RIGHT', 'MAIN']

    // Dark basalt desert ballast bed (high contrast against warm sand!)
    for (const name of allSegments) {
      this._strokeSegment(ctx, name, 46, '#2b221e')
      this._strokeSegment(ctx, name, 40, '#463b35')
      this._strokeSegment(ctx, name, 32, '#574a42')
    }

    // Active switch route highlight glow
    const activeColor = switchDirection === 'LEFT' ? '#0ea5e9' : '#f59e0b'
    ctx.save()
    ctx.globalAlpha = 0.42
    this._strokeSegment(ctx, 'MAIN', 36, activeColor)
    this._strokeSegment(ctx, switchDirection, 36, activeColor)
    ctx.restore()

    // Dense detailed wooden railway ties (dark outline + warm timber + top highlight)
    for (const name of allSegments) {
      const len = this.layout.getLength(name)
      for (let d = 6; d < len; d += 14) {
        const pt = this.layout.sample(name, d)
        const nx = -Math.sin(pt.angle) * 14
        const ny = Math.cos(pt.angle) * 14

        ctx.strokeStyle = '#3b2110'
        ctx.lineWidth = 6
        ctx.lineCap = 'butt'
        ctx.beginPath()
        ctx.moveTo(pt.x - nx, pt.y - ny)
        ctx.lineTo(pt.x + nx, pt.y + ny)
        ctx.stroke()

        ctx.strokeStyle = '#7c4c27'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(pt.x - nx * 0.9, pt.y - ny * 0.9)
        ctx.lineTo(pt.x + nx * 0.9, pt.y + ny * 0.9)
        ctx.stroke()
      }
    }

    // Twin steel rails with crisp dark flange underneath
    for (const name of allSegments) {
      this._strokeRails(ctx, name, 9.5, '#1e293b', 5.0)
      this._strokeRails(ctx, name, 9.5, '#cbd5e1', 2.8)
    }

    const railTint = switchDirection === 'LEFT' ? '#7dd3fc' : '#fde047'
    this._strokeRails(ctx, switchDirection, 9.5, railTint, 2.4)

    // Hazard stop bar before signal
    ctx.fillStyle = '#1c120c'
    ctx.fillRect(570, SIGNAL_STOP_Y - 8, 60, 16)
    ctx.fillStyle = '#facc15'
    ctx.fillRect(572, SIGNAL_STOP_Y - 6, 56, 12)
    ctx.fillStyle = '#1c120c'
    for (let sx = 578; sx < 622; sx += 12) {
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
      const px = isLeft ? st.x - 102 : st.x + 34
      const flash = stationFlash[key]

      // Ground drop shadow
      ctx.fillStyle = 'rgba(42, 24, 14, 0.4)'
      ctx.fillRect(px + 6, st.y - 66, 68, 142)

      // Dark pixel outline + weathered timber platform
      ctx.fillStyle = '#1c120c'
      ctx.fillRect(px - 2, st.y - 72, 72, 144)
      ctx.fillStyle = flash > 0 ? '#ffffff' : '#6b4f3a'
      ctx.fillRect(px, st.y - 70, 68, 140)

      // Platform plank lines
      ctx.fillStyle = '#4e3727'
      for (let py = st.y - 62; py < st.y + 68; py += 10) {
        ctx.fillRect(px, py, 68, 2)
      }

      // Colored station canopy roof with dark outline & detailed pixel shingles
      ctx.fillStyle = '#1c120c'
      ctx.fillRect(px + 4, st.y - 62, 60, 124)
      ctx.fillStyle = st.color
      ctx.fillRect(px + 6, st.y - 60, 56, 120)

      // Roof ridge + shingle shadow bands
      ctx.fillStyle = st.dark
      ctx.fillRect(px + 28, st.y - 58, 12, 116)
      for (let ry = st.y - 50; ry < st.y + 56; ry += 12) {
        ctx.fillRect(px + 6, ry, 56, 2)
      }

      // Sunlit roof ridge highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
      ctx.fillRect(px + 30, st.y - 56, 4, 112)
    }
  }

  private _drawStationLabels(
    ctx: CanvasRenderingContext2D,
    labels?: GameLabels,
  ): void {
    ctx.save()
    ctx.font = '10px "Press Start 2P", monospace'
    ctx.textAlign = 'center'
    for (const key of ['LEFT', 'RIGHT'] as const) {
      const st = STATIONS[key]
      const text =
        key === 'LEFT'
          ? (labels?.stationLeft ?? st.label)
          : (labels?.stationRight ?? st.label)
      const labelX = key === 'LEFT' ? st.x - 102 : st.x + 102
      ctx.fillStyle = '#1c120c'
      ctx.fillText(text, labelX + 2, st.y + 92)
      ctx.fillStyle = st.color
      ctx.fillText(text, labelX, st.y + 90)
    }
    ctx.restore()
  }

  private _drawSignalPost(
    ctx: CanvasRenderingContext2D,
    signalState: SignalState,
  ): void {
    const isStop = signalState === 'STOP'
    const x = 670
    const y = SIGNAL_STOP_Y

    ctx.fillStyle = 'rgba(42, 24, 14, 0.38)'
    ctx.fillRect(x - 14, y - 34, 38, 78)
    ctx.fillStyle = '#1c120c'
    ctx.fillRect(x - 22, y - 44, 44, 88)
    ctx.fillStyle = isStop ? '#ef4444' : '#22c55e'
    ctx.fillRect(x - 20, y - 42, 40, 84)
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(x - 16, y - 38, 32, 76)

    // Hooded pixel lamps
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 12, y - 30, 24, 24)
    ctx.fillRect(x - 12, y + 6, 24, 24)

    ctx.fillStyle = isStop ? '#ef4444' : '#450a0a'
    ctx.fillRect(x - 10, y - 28, 20, 20)
    if (isStop) {
      ctx.fillStyle = '#fecaca'
      ctx.fillRect(x - 6, y - 24, 6, 6)
    }

    ctx.fillStyle = isStop ? '#052e16' : '#22c55e'
    ctx.fillRect(x - 10, y + 8, 20, 20)
    if (!isStop) {
      ctx.fillStyle = '#bbf7d0'
      ctx.fillRect(x - 6, y + 12, 6, 6)
    }
  }

  private _drawSignalLabel(
    ctx: CanvasRenderingContext2D,
    signalState: SignalState,
    labels?: GameLabels,
  ): void {
    const isStop = signalState === 'STOP'
    const text = isStop
      ? (labels?.signalStop ?? 'STOP')
      : (labels?.signalGo ?? 'JALAN')
    ctx.save()
    ctx.font = '10px "Press Start 2P", monospace'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#1c120c'
    ctx.fillText(text, 698, SIGNAL_STOP_Y + 2)
    ctx.fillStyle = isStop ? '#fecaca' : '#bbf7d0'
    ctx.fillText(text, 696, SIGNAL_STOP_Y)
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

    ctx.fillStyle = '#1c120c'
    ctx.fillRect(-26, -26, 52, 52)
    ctx.fillStyle = color
    ctx.fillRect(-24, -24, 48, 48)
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(-20, -20, 40, 40)

    ctx.rotate(isLeft ? Math.PI * 0.72 : Math.PI * 0.28)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(14, 0)
    ctx.lineTo(-9, -11)
    ctx.lineTo(-9, 11)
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
      ctx.fillStyle = '#1c120c'
      ctx.fillRect(-2, -6, 76, 12)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, -4, 72, 8)
      ctx.fillStyle = '#ef4444'
      for (let gx = 8; gx < 66; gx += 16) {
        ctx.fillRect(gx, -4, 8, 8)
      }
      ctx.restore()

      ctx.fillStyle = '#1c120c'
      ctx.fillRect(-12, -12, 24, 24)
      ctx.fillStyle = '#334155'
      ctx.fillRect(-10, -10, 20, 20)
      ctx.fillStyle = blink ? '#ef4444' : '#450a0a'
      ctx.fillRect(-6, -6, 12, 12)
      if (blink) {
        ctx.fillStyle = '#fecaca'
        ctx.fillRect(-4, -4, 4, 4)
      }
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
      const w = isHead ? 44 : 36
      const h = isHead ? 26 : 22

      ctx.save()
      ctx.translate(car.x, car.y)
      ctx.rotate(car.angle)

      // Coupler link behind car
      if (i > 0) {
        ctx.fillStyle = '#1c120c'
        ctx.fillRect(w / 2 - 2, -4, 12, 8)
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(28, 18, 12, 0.45)'
      ctx.fillRect(-w / 2 + 2, -h / 2 + 6, w, h)

      // Stepped pixel headlight cone
      if (isHead) {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.30)'
        ctx.fillRect(w / 2 + 2, -8, 24, 16)
        ctx.fillStyle = 'rgba(254, 240, 138, 0.16)'
        ctx.fillRect(w / 2 + 26, -14, 22, 28)
      }

      // Wheel bogies peeking slightly along sides
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(-w / 2 + 6, -h / 2 - 4, 8, h + 8)
      ctx.fillRect(w / 2 - 14, -h / 2 - 4, 8, h + 8)

      // Outer crisp dark pixel outline + main body
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4)
      ctx.fillStyle = train.palette.body
      ctx.fillRect(-w / 2, -h / 2, w, h)

      // Side highlight trim along top edge
      ctx.fillStyle = train.palette.accent
      ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, 4)

      // Roof cabin block + pixel vents/ribs
      ctx.fillStyle = isHead ? train.palette.roof : train.palette.stripe
      ctx.fillRect(-w / 2 + 6, -h / 2 + 6, w - 16, h - 12)
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(-w / 2 + 12, -h / 2 + 8, 2, h - 16)
      ctx.fillRect(-w / 2 + 20, -h / 2 + 8, 2, h - 16)

      if (isHead) {
        // Cowcatcher / front bumper + windshield + twin pixel headlights
        ctx.fillStyle = '#0f172a'
        ctx.fillRect(w / 2 - 10, -h / 2 + 4, 6, h - 8)
        ctx.fillStyle = '#38bdf8'
        ctx.fillRect(w / 2 - 8, -h / 2 + 6, 2, h - 12)
        ctx.fillStyle = '#fef08a'
        ctx.fillRect(w / 2 - 2, -8, 4, 4)
        ctx.fillRect(w / 2 - 2, 4, 4, 4)
        // Smokestack pixel dot
        ctx.fillStyle = '#1e293b'
        ctx.fillRect(w / 2 - 18, -4, 6, 8)
        ctx.fillStyle = '#475569'
        ctx.fillRect(w / 2 - 16, -2, 2, 4)
      }
      ctx.restore()
    }

    // Waiting steam bar above stopped locomotive
    if (train.waitingAtSignal && train.waitTime > 0.2) {
      const ratio = Math.min(1, train.waitTime / train.maxWaitPatience)
      const { x, y } = train.head
      const pulse = ratio > 0.7 && Math.sin(time * 18) > 0 ? -2 : 0

      ctx.fillStyle = '#1c120c'
      ctx.fillRect(x - 24, y - 36 + pulse, 48, 10)
      ctx.fillStyle = ratio > 0.72 ? '#ef4444' : '#facc15'
      ctx.fillRect(
        x - 22,
        y - 34 + pulse,
        Math.max(4, Math.round(44 * ratio)),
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
    ctx.lineWidth = 4
    ctx.setLineDash([8, 8])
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
    ctx.fillStyle = '#1c120c'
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
    labels?: GameLabels,
  ): void {
    const progress = 1 - Math.max(0, tg.remaining / tg.duration)
    const bob = Math.sin(time * 14) > 0 ? 0 : -2

    let x = 600
    let y = 54 + bob
    let label =
      tg.kind === 'BLUE'
        ? (labels?.telegraphBlue ?? '< BIRU')
        : (labels?.telegraphAmber ?? 'KUNING >')
    let color = tg.kind === 'BLUE' ? '#0284c7' : '#d97706'

    if (tg.kind === 'CROSS') {
      x = tg.initialSegment === 'CROSS_EW' ? WORLD_W - 84 : 84
      y = CROSSING_Y - 58 + bob
      label =
        tg.initialSegment === 'CROSS_EW'
          ? (labels?.telegraphCrossLeft ?? '< LINTAS')
          : (labels?.telegraphCrossRight ?? 'LINTAS >')
      color = '#dc2626'
    } else if (tg.express) {
      label =
        tg.kind === 'BLUE'
          ? (labels?.telegraphExpressLeft ?? 'FAST <')
          : (labels?.telegraphExpressRight ?? 'FAST >')
    }

    const w = 136
    const h = 42
    const left = Math.round(x - w / 2)
    const top = Math.round(y - h / 2)

    ctx.save()
    ctx.fillStyle = 'rgba(42, 24, 14, 0.42)'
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
