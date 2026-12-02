import { SIGNALMAN_POS } from './track-layout'
import type {
  ActivePose,
  LivePoseInput,
  SemaphoreCommand,
  SignalState,
  SwitchDirection,
} from './types'

export interface SignalmanDrawState {
  switchDirection: SwitchDirection
  signalState: SignalState
  time: number
}

/**
 * Pixel-art 2D Signalman Mascot standing on the central island.
 * Mirrors real-time camera arm angles (or animates poses on keyboard)
 * with classic red-and-yellow pixel semaphore flags.
 */
export class SignalmanAvatar {
  readonly x = SIGNALMAN_POS.x
  readonly y = SIGNALMAN_POS.y

  leftAngle = -112
  rightAngle = -68
  targetLeft = -112
  targetRight = -68

  activePose: ActivePose = 'NEUTRAL'
  holdProgress = 0
  commandFlash: SemaphoreCommand | null = null
  commandFlashTimer = 0
  keyboardPoseTimer = 0

  setCameraPose(input: LivePoseInput): void {
    this.activePose = input.activePose ?? 'NEUTRAL'
    this.holdProgress = input.holdProgress ?? 0
    if (input.angles) {
      this.targetLeft =
        typeof input.angles.left === 'number' ? input.angles.left : -112
      this.targetRight =
        typeof input.angles.right === 'number' ? input.angles.right : -68
    }
  }

  triggerCommandPose(cmd: SemaphoreCommand): void {
    this.commandFlash = cmd
    this.commandFlashTimer = 0.85
    this.keyboardPoseTimer = 0.65

    if (cmd === 'LEFT') {
      this.targetLeft = 160
      this.targetRight = -68
    } else if (cmd === 'RIGHT') {
      this.targetLeft = -112
      this.targetRight = 20
    } else if (cmd === 'STOP') {
      this.targetLeft = 180
      this.targetRight = 0
    } else {
      this.targetLeft = 132
      this.targetRight = 48
    }
  }

  update(dt: number, hasLiveCamera: boolean): void {
    if (this.commandFlashTimer > 0) {
      this.commandFlashTimer = Math.max(0, this.commandFlashTimer - dt)
    }

    if (!hasLiveCamera) {
      if (this.keyboardPoseTimer > 0) {
        this.keyboardPoseTimer = Math.max(0, this.keyboardPoseTimer - dt)
      } else {
        this.targetLeft = -112
        this.targetRight = -68
      }
    }

    this.leftAngle = lerpAngleDeg(
      this.leftAngle,
      this.targetLeft,
      Math.min(1, dt * 16),
    )
    this.rightAngle = lerpAngleDeg(
      this.rightAngle,
      this.targetRight,
      Math.min(1, dt * 16),
    )
  }

  /** Drawn into the low-res pixel buffer. */
  draw(ctx: CanvasRenderingContext2D, state: SignalmanDrawState): void {
    const { switchDirection, signalState, time } = state
    const { x, y } = this
    ctx.save()

    // Octagonal pixel stone plaza
    const accent =
      signalState === 'STOP'
        ? '#ef4444'
        : switchDirection === 'LEFT'
          ? '#38bdf8'
          : '#f59e0b'

    this._fillOctagon(ctx, x + 3, y + 6, 76, 'rgba(2, 6, 23, 0.4)')
    this._fillOctagon(ctx, x, y, 76, accent)
    this._fillOctagon(ctx, x, y, 70, '#1e293b')
    this._fillOctagon(ctx, x, y, 56, '#273549')

    // Stepped hold progress arc around plaza
    if (this.activePose !== 'NEUTRAL' && this.holdProgress > 0) {
      ctx.beginPath()
      ctx.arc(
        x,
        y,
        82,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * this.holdProgress,
      )
      ctx.strokeStyle = this.holdProgress >= 1 ? '#22c55e' : '#38bdf8'
      ctx.lineWidth = 7
      ctx.stroke()
    }

    // Stepped 2-frame retro idle bob
    const bob = Math.sin(time * 5) > 0 ? 0 : 3
    const bodyY = y + 9 + bob

    // Semaphore arms + flags
    this._drawFlagArm(ctx, x - 15, bodyY - 9, this.leftAngle, true)
    this._drawFlagArm(ctx, x + 15, bodyY - 9, this.rightAngle, false)

    // Pixel boots
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 12, bodyY + 21, 9, 9)
    ctx.fillRect(x + 3, bodyY + 21, 9, 9)

    // Blocky high-vis vest torso
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 18, bodyY - 12, 36, 36)
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(x - 15, bodyY - 9, 30, 30)

    // Reflective yellow vest stripes
    ctx.fillStyle = '#facc15'
    ctx.fillRect(x - 15, bodyY - 3, 30, 6)
    ctx.fillRect(x - 15, bodyY + 9, 30, 6)

    // Blocky pixel head
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 15, bodyY - 39, 30, 27)
    ctx.fillStyle = '#fde68a'
    ctx.fillRect(x - 12, bodyY - 36, 24, 21)

    // Stationmaster cap (blue + gold band + brim)
    ctx.fillStyle = '#1d4ed8'
    ctx.fillRect(x - 15, bodyY - 45, 30, 9)
    ctx.fillStyle = '#facc15'
    ctx.fillRect(x - 15, bodyY - 39, 30, 3)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 18, bodyY - 36, 36, 3)

    // Pixel eyes
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 9, bodyY - 27, 4, 4)
    ctx.fillRect(x + 5, bodyY - 27, 4, 4)

    ctx.restore()
  }

  /** Drawn on crisp pixel-font display pass above world. */
  drawCommandBadge(ctx: CanvasRenderingContext2D): void {
    if (this.commandFlashTimer <= 0 || !this.commandFlash) return
    const alpha = Math.min(1, this.commandFlashTimer * 2)
    const lift = Math.round((0.85 - this.commandFlashTimer) * 20)
    const labels: Record<SemaphoreCommand, string> = {
      LEFT: '< KIRI',
      RIGHT: 'KANAN >',
      STOP: 'STOP!',
      GO: 'JALAN!',
    }
    const colors: Record<SemaphoreCommand, string> = {
      LEFT: '#38bdf8',
      RIGHT: '#f59e0b',
      STOP: '#ef4444',
      GO: '#22c55e',
    }

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.font = '12px "Press Start 2P", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const bx = Math.round(this.x)
    const by = Math.round(this.y - 96 - lift)
    ctx.fillStyle = '#020617'
    ctx.fillText(labels[this.commandFlash], bx + 3, by + 3)
    ctx.fillStyle = colors[this.commandFlash]
    ctx.fillText(labels[this.commandFlash], bx, by)
    ctx.restore()
  }

  private _fillOctagon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string,
  ): void {
    const c = r * 0.42
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(cx - c, cy - r)
    ctx.lineTo(cx + c, cy - r)
    ctx.lineTo(cx + r, cy - c)
    ctx.lineTo(cx + r, cy + c)
    ctx.lineTo(cx + c, cy + r)
    ctx.lineTo(cx - c, cy + r)
    ctx.lineTo(cx - r, cy + c)
    ctx.lineTo(cx - r, cy - c)
    ctx.closePath()
    ctx.fill()
  }

  private _drawFlagArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    angleDeg: number,
    isLeft: boolean,
  ): void {
    const rad = (-angleDeg * Math.PI) / 180
    const armLen = 30
    const stickLen = 60

    const handX = sx + Math.cos(rad) * armLen
    const handY = sy + Math.sin(rad) * armLen
    const tipX = sx + Math.cos(rad) * stickLen
    const tipY = sy + Math.sin(rad) * stickLen

    // Arm
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(handX, handY)
    ctx.strokeStyle = '#334155'
    ctx.lineWidth = 9
    ctx.lineCap = 'butt'
    ctx.stroke()

    // Flag stick
    ctx.beginPath()
    ctx.moveTo(handX, handY)
    ctx.lineTo(tipX, tipY)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 4
    ctx.stroke()

    // Classic red & yellow semaphore flag
    const perpX = -Math.sin(rad) * (isLeft ? -1 : 1)
    const perpY = Math.cos(rad) * (isLeft ? -1 : 1)
    const baseX = sx + Math.cos(rad) * (stickLen - 24)
    const baseY = sy + Math.sin(rad) * (stickLen - 24)
    const flagSize = 24

    const c1 = { x: baseX, y: baseY }
    const c2 = { x: tipX, y: tipY }
    const c3 = { x: tipX + perpX * flagSize, y: tipY + perpY * flagSize }
    const c4 = { x: baseX + perpX * flagSize, y: baseY + perpY * flagSize }

    ctx.beginPath()
    ctx.moveTo(c1.x, c1.y)
    ctx.lineTo(c2.x, c2.y)
    ctx.lineTo(c3.x, c3.y)
    ctx.closePath()
    ctx.fillStyle = '#ef4444'
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(c1.x, c1.y)
    ctx.lineTo(c3.x, c3.y)
    ctx.lineTo(c4.x, c4.y)
    ctx.closePath()
    ctx.fillStyle = '#facc15'
    ctx.fill()
  }
}

function lerpAngleDeg(current: number, target: number, t: number): number {
  const diff = ((target - current + 540) % 360) - 180
  return current + diff * t
}
