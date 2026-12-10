import spriteBothUpUrl from '../../assets/game/kirinaikkanannaik.png'
import spriteLeftUpUrl from '../../assets/game/kiriturunkanannaik.png'
import spriteBothDownUrl from '../../assets/game/kiriturunkananturun.png'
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

type SpriteKey = 'bothUp' | 'leftUp' | 'bothDown'

function loadSprite(url: string): HTMLImageElement {
  const img = new Image()
  img.src = url
  return img
}

/**
 * Pixel-art 2D Signalman Mascot standing on the central octagonal island.
 * Uses the user's custom transparent PNG pixel sprites for each semaphore pose
 * (with horizontal flip on kiriturunkanannaik.png for RIGHT).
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
  hasLiveCamera = false

  private readonly sprites: Record<SpriteKey, HTMLImageElement>

  constructor() {
    this.sprites = {
      bothUp: loadSprite(spriteBothUpUrl),
      leftUp: loadSprite(spriteLeftUpUrl),
      bothDown: loadSprite(spriteBothDownUrl),
    }
  }

  setCameraPose(input: LivePoseInput): void {
    this.hasLiveCamera = true
    this.activePose = input.activePose ?? 'NEUTRAL'
    this.holdProgress = input.holdProgress ?? 0
    if (input.angles) {
      this.targetLeft =
        typeof input.angles.left === 'number' ? input.angles.left : -112
      this.targetRight =
        typeof input.angles.right === 'number' ? input.angles.right : -68
    }
  }

  clearCameraPose(): void {
    this.hasLiveCamera = false
    this.activePose = 'NEUTRAL'
    this.holdProgress = 0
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
    this.hasLiveCamera = hasLiveCamera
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

  /** Drawn into the 600x380 pixel buffer (desert stone plaza & hold-progress ring). */
  draw(ctx: CanvasRenderingContext2D, state: SignalmanDrawState): void {
    const { switchDirection, signalState } = state
    const { x, y } = this
    ctx.save()

    const accent =
      signalState === 'STOP'
        ? '#ef4444'
        : switchDirection === 'LEFT'
          ? '#38bdf8'
          : '#f59e0b'

    // Shadow + dark outline + accent rim + weathered desert stone tiles
    this._fillOctagon(ctx, x + 4, y + 6, 80, 'rgba(42, 24, 14, 0.42)')
    this._fillOctagon(ctx, x, y, 80, '#291c14')
    this._fillOctagon(ctx, x, y, 76, accent)
    this._fillOctagon(ctx, x, y, 70, '#57463b')
    this._fillOctagon(ctx, x, y, 60, '#6e5a4d')

    // Pixel stone paving joints on plaza
    ctx.fillStyle = '#47382f'
    ctx.fillRect(x - 48, y - 2, 96, 2)
    ctx.fillRect(x - 2, y - 48, 2, 96)
    ctx.fillRect(x - 36, y - 26, 72, 2)
    ctx.fillRect(x - 36, y + 24, 72, 2)

    if (this.activePose !== 'NEUTRAL' && this.holdProgress > 0) {
      ctx.beginPath()
      ctx.arc(
        x,
        y,
        86,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * this.holdProgress,
      )
      ctx.strokeStyle = this.holdProgress >= 1 ? '#22c55e' : '#38bdf8'
      ctx.lineWidth = 6
      ctx.stroke()
    }

    ctx.restore()
  }

  /** Drawn on Pass 2 (crisp nearest-neighbor) so all custom sprite pixels stay sharp. */
  drawSprite(ctx: CanvasRenderingContext2D, state: SignalmanDrawState): void {
    const { key, flipX } = this._resolveSprite(state)
    const img = this.sprites[key]
    if (!img.complete || img.naturalWidth === 0) return

    const bob = Math.sin(state.time * 5) > 0 ? 0 : 3
    const popScale =
      this.commandFlashTimer > 0.65
        ? 1 + (this.commandFlashTimer - 0.65) * 0.45
        : 1
    const size = Math.round(148 * popScale)

    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.translate(Math.round(this.x), Math.round(this.y - 6 + bob))
    if (flipX) {
      ctx.scale(-1, 1)
    }

    // Subtle pixel shadow beneath boots
    ctx.fillStyle = 'rgba(2, 6, 23, 0.38)'
    ctx.fillRect(-26, size * 0.44, 52, 9)

    ctx.drawImage(img, -size / 2, -size / 2, size, size)
    ctx.restore()
  }

  /** Drawn on crisp pixel-font display pass above world. */
  drawCommandBadge(
    ctx: CanvasRenderingContext2D,
    badgeLabels?: Readonly<Record<SemaphoreCommand, string>>,
  ): void {
    if (this.commandFlashTimer <= 0 || !this.commandFlash) return
    const alpha = Math.min(1, this.commandFlashTimer * 2)
    const lift = Math.round((0.85 - this.commandFlashTimer) * 20)
    const labels: Readonly<Record<SemaphoreCommand, string>> = badgeLabels ?? {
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
    const by = Math.round(this.y - 98 - lift)
    ctx.fillStyle = '#020617'
    ctx.fillText(labels[this.commandFlash], bx + 3, by + 3)
    ctx.fillStyle = colors[this.commandFlash]
    ctx.fillText(labels[this.commandFlash], bx, by)
    ctx.restore()
  }

  private _resolveSprite(state: SignalmanDrawState): {
    key: SpriteKey
    flipX: boolean
  } {
    // 1. Live camera pose (if actively held), otherwise the last issued command
    const pose: ActivePose | null =
      this.activePose !== 'NEUTRAL' ? this.activePose : this.commandFlash

    if (pose === 'STOP') {
      return { key: 'bothDown', flipX: false }
    }
    if (pose === 'GO') {
      return { key: 'bothUp', flipX: false }
    }
    if (pose === 'LEFT') {
      return { key: 'leftUp', flipX: false }
    }
    if (pose === 'RIGHT') {
      return { key: 'leftUp', flipX: true }
    }

    // 2. Fallback before any command is issued
    if (state.signalState === 'STOP') {
      return { key: 'bothDown', flipX: false }
    }
    return { key: 'leftUp', flipX: state.switchDirection === 'RIGHT' }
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
}

function lerpAngleDeg(current: number, target: number, t: number): number {
  const diff = ((target - current + 540) % 360) - 180
  return current + diff * t
}
