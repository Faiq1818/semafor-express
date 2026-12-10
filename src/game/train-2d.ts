import type { TrackLayout } from './track-layout'
import type {
  BranchName,
  SegmentName,
  SignalState,
  SwitchDirection,
  TrackSample,
  TrainInitOptions,
  TrainKind,
  TrainPalette,
} from './types'

let nextTrainId = 1

export const TRAIN_PALETTES: Record<TrainKind, TrainPalette> = {
  BLUE: {
    body: '#0ea5e9',
    roof: '#e0f2fe',
    accent: '#38bdf8',
    stripe: '#0284c7',
    target: 'LEFT',
    badge: '◀',
  },
  AMBER: {
    body: '#f59e0b',
    roof: '#fef3c7',
    accent: '#fbbf24',
    stripe: '#b45309',
    target: 'RIGHT',
    badge: '▶',
  },
  CROSS: {
    body: '#dc2626',
    roof: '#450a0a',
    accent: '#f87171',
    stripe: '#991b1b',
    target: null,
    badge: '!',
  },
}

export interface TrainUpdateContext {
  signalState: SignalState
  switchDirection: SwitchDirection
  onSteam?: (x: number, y: number, intense: boolean) => void
  onBraking?: (x: number, y: number) => void
}

/**
 * Articulated 2D train entity that bends smoothly along TrackLayout curves.
 */
export class Train2D {
  readonly id: number
  readonly layout: TrackLayout
  readonly kind: TrainKind
  readonly express: boolean
  readonly palette: TrainPalette
  readonly targetBranch: BranchName | null
  readonly carCount: number
  readonly carSpacing = 44
  readonly maxWaitPatience = 7.5

  segment: SegmentName
  prevSegment: SegmentName | null = null
  prevSegmentLength = 0

  maxSpeed: number
  currentSpeed: number
  distance = 0

  waitingAtSignal = false
  waitTime = 0

  passedCrossing = false
  closeCallAwarded = false
  finished = false
  crashed = false
  steamTimer = 0

  cars: TrackSample[] = []

  constructor(layout: TrackLayout, options: TrainInitOptions = {}) {
    const {
      kind = 'BLUE',
      express = false,
      initialSegment = 'MAIN',
      speed = 165,
      carCount = 3,
    } = options

    this.id = nextTrainId++
    this.layout = layout
    this.kind = kind
    this.express = express
    this.palette = TRAIN_PALETTES[kind]
    this.targetBranch = this.palette.target

    this.segment = initialSegment
    this.maxSpeed = speed
    this.currentSpeed = speed
    this.carCount = carCount

    this._syncCars()
  }

  get head(): TrackSample {
    return this.cars[0]
  }

  get segmentLength(): number {
    return this.layout.getLength(this.segment)
  }

  update(dt: number, ctx: TrainUpdateContext): void {
    if (this.finished || this.crashed) return

    const { signalState, switchDirection, onSteam, onBraking } = ctx
    let targetSpeed = this.maxSpeed
    this.waitingAtSignal = false

    // Obey red signal right before MAIN stop line
    if (this.kind !== 'CROSS' && this.segment === 'MAIN') {
      const stopDist = this.layout.signalStopDist
      if (
        signalState === 'STOP' &&
        this.distance >= stopDist - 95 &&
        this.distance <= stopDist + 8
      ) {
        targetSpeed = 0
        if (this.currentSpeed < 18) {
          this.waitingAtSignal = true
          this.waitTime += dt
        }
      }
    }

    const wasMoving = this.currentSpeed > 35
    const accel = targetSpeed < this.currentSpeed ? 420 : 230
    if (this.currentSpeed < targetSpeed) {
      this.currentSpeed = Math.min(targetSpeed, this.currentSpeed + accel * dt)
    } else if (this.currentSpeed > targetSpeed) {
      this.currentSpeed = Math.max(targetSpeed, this.currentSpeed - accel * dt)
      if (wasMoving && targetSpeed === 0 && onBraking) {
        onBraking(this.head.x, this.head.y)
      }
    }

    if (!this.waitingAtSignal && this.waitTime > 0) {
      this.waitTime = Math.max(0, this.waitTime - dt * 2.0)
    }

    this.distance += this.currentSpeed * dt

    // Transition from MAIN onto active switch branch
    if (this.distance >= this.segmentLength) {
      if (this.segment === 'MAIN') {
        const overflow = this.distance - this.segmentLength
        this.prevSegment = 'MAIN'
        this.prevSegmentLength = this.segmentLength
        this.segment = switchDirection
        this.distance = overflow
      } else {
        this.finished = true
        return
      }
    }

    this._syncCars()

    // Emit periodic locomotive steam puffs
    this.steamTimer += dt * (this.waitingAtSignal ? 2.4 : 1.0)
    if (this.steamTimer >= 0.14 && onSteam) {
      this.steamTimer = 0
      onSteam(this.head.x, this.head.y, this.waitingAtSignal)
    }
  }

  private _syncCars(): void {
    const cars: TrackSample[] = []
    for (let i = 0; i < this.carCount; i += 1) {
      const d = this.distance - i * this.carSpacing
      let sample: TrackSample
      if (d >= 0) {
        sample = this.layout.sample(this.segment, d)
      } else if (this.prevSegment) {
        sample = this.layout.sample(
          this.prevSegment,
          Math.max(0, this.prevSegmentLength + d),
        )
      } else {
        sample = this.layout.sample(this.segment, 0)
      }
      cars.push(sample)
    }
    this.cars = cars
  }
}
