import { ParticlesFX } from './particles-fx'
import { Renderer2D } from './renderer-2d'
import { SignalmanAvatar } from './signalman-avatar'
import { SoundFX } from './sound-fx'
import { CROSSING_Y, STATIONS, TrackLayout } from './track-layout'
import { Train2D } from './train-2d'
import type {
  BranchName,
  GameEngineOptions,
  GameLabels,
  GameSnapshot,
  GameStatus,
  LivePoseInput,
  Point2D,
  SemaphoreCommand,
  SignalState,
  SwitchDirection,
  TelegraphItem,
} from './types'

/**
 * 2D Tactical Railway Switcher engine (Konsep A).
 * Input-agnostic: accepts commands from MediaPipe pose, Web Speech API voice, or keyboard.
 */
export class GameEngine2D {
  readonly layout: TrackLayout
  readonly renderer: Renderer2D
  readonly signalman: SignalmanAvatar
  readonly fx: ParticlesFX
  readonly sound: SoundFX

  private readonly onStateChange: (snapshot: GameSnapshot) => void
  private readonly onFrameRendered?: (nowMs: number) => void
  private labels: GameLabels | undefined

  state: GameStatus = 'IDLE'
  switchDirection: SwitchDirection = 'LEFT'
  signalState: SignalState = 'GO'

  trains: Train2D[] = []
  telegraphs: TelegraphItem[] = []
  score = 0
  clearedCount = 0
  combo = 1
  maxCombo = 1
  wave = 1
  lives = 3

  elapsed = 0
  hitStopTimer = 0
  gateProgress = 0
  stationFlash: Record<BranchName, number> = { LEFT: 0, RIGHT: 0 }
  hasLiveCamera = false

  private _mainSpawnTimer = 1.0
  private _crossSpawnTimer = 9.5
  private _bellTimer = 0
  private _lastTime = performance.now()
  private _rafId: number | null = null

  constructor(container: HTMLElement, options: GameEngineOptions = {}) {
    this.layout = new TrackLayout()
    this.renderer = new Renderer2D(container, this.layout)
    this.signalman = new SignalmanAvatar()
    this.fx = new ParticlesFX()
    this.sound = new SoundFX()
    this.onStateChange = options.onStateChange ?? (() => undefined)
    this.onFrameRendered = options.onFrameRendered
    this.labels = options.labels
  }

  setLabels(labels: GameLabels): void {
    this.labels = labels
  }

  startRenderLoop(): void {
    if (this._rafId !== null) return
    const tick = (now: number): void => {
      const rawDt = Math.min(0.05, (now - this._lastTime) / 1000)
      this._lastTime = now
      this.update(rawDt)
      this.render()
      this.onFrameRendered?.(performance.now())
      this._rafId = window.requestAnimationFrame(tick)
    }
    this._lastTime = performance.now()
    this._rafId = window.requestAnimationFrame(tick)
  }

  setMuted(muted: boolean): void {
    this.sound.setMuted(muted)
  }

  setLivePose(input: LivePoseInput): void {
    this.hasLiveCamera = true
    this.signalman.setCameraPose(input)
  }

  clearLivePose(): void {
    this.hasLiveCamera = false
    this.signalman.clearCameraPose()
  }

  startNewGame(): void {
    this.trains = []
    this.telegraphs = []
    this.fx.reset()

    this.score = 0
    this.clearedCount = 0
    this.combo = 1
    this.maxCombo = 1
    this.wave = 1
    this.lives = 3
    this.hitStopTimer = 0
    this.gateProgress = 0
    this.stationFlash = { LEFT: 0, RIGHT: 0 }

    this.switchDirection = 'LEFT'
    this.signalState = 'GO'
    this._mainSpawnTimer = 0.6
    this._crossSpawnTimer = 10.5
    this._bellTimer = 0

    this.state = 'PLAYING'
    this._emitState('START')
  }

  applyCommand(command: SemaphoreCommand): void {
    if (this.state !== 'PLAYING') return

    switch (command) {
      case 'LEFT':
        if (this.switchDirection !== 'LEFT') {
          this.switchDirection = 'LEFT'
          this.sound.playSwitch()
          this.fx.spawnBurst(600, 304, '#38bdf8', 8, 90)
        }
        break
      case 'RIGHT':
        if (this.switchDirection !== 'RIGHT') {
          this.switchDirection = 'RIGHT'
          this.sound.playSwitch()
          this.fx.spawnBurst(600, 304, '#f59e0b', 8, 90)
        }
        break
      case 'STOP':
        if (this.signalState !== 'STOP') {
          this.signalState = 'STOP'
          this.sound.playStop()
        }
        break
      case 'GO':
        if (this.signalState !== 'GO') {
          this.signalState = 'GO'
          this.sound.playGo()
        }
        break
    }

    this.signalman.triggerCommandPose(command)
    this._emitState(command)
  }

  update(rawDt: number): void {
    this.elapsed += rawDt
    this.signalman.update(rawDt, this.hasLiveCamera)
    this.fx.update(rawDt)

    this.stationFlash.LEFT = Math.max(0, this.stationFlash.LEFT - rawDt * 2.5)
    this.stationFlash.RIGHT = Math.max(0, this.stationFlash.RIGHT - rawDt * 2.5)

    if (this.state !== 'PLAYING') return

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt)
      return
    }

    const dt = rawDt

    const crossingActive =
      this.trains.some((t) => t.kind === 'CROSS') ||
      this.telegraphs.some((tg) => tg.kind === 'CROSS')
    const gateTarget = crossingActive ? 1 : 0
    this.gateProgress += (gateTarget - this.gateProgress) * Math.min(1, dt * 7)

    if (crossingActive) {
      this._bellTimer -= dt
      if (this._bellTimer <= 0) {
        this.sound.playCrossingBell()
        this._bellTimer = 0.72
      }
    } else {
      this._bellTimer = 0
    }

    this._updateSpawners(dt)
    this._updateTelegraphs(dt)

    for (let i = this.trains.length - 1; i >= 0; i -= 1) {
      const train = this.trains[i]
      train.update(dt, {
        signalState: this.signalState,
        switchDirection: this.switchDirection,
        onSteam: (x, y, intense) => this.fx.spawnSteam(x, y, intense),
        onBraking: (x, y) => this.fx.spawnBurst(x, y, '#fef08a', 6, 70),
      })

      if (
        train.kind !== 'CROSS' &&
        !train.closeCallAwarded &&
        train.segment !== 'MAIN' &&
        train.head.y > CROSSING_Y + 26
      ) {
        const nearCross = this.trains.some(
          (other) =>
            other.kind === 'CROSS' &&
            other.cars.some(
              (c) => Math.hypot(c.x - train.head.x, c.y - train.head.y) < 138,
            ),
        )
        if (nearCross) {
          train.closeCallAwarded = true
          this.score += 250
          this.hitStopTimer = 0.045
          this.sound.playCloseCall()
          this.fx.spawnBurst(train.head.x, train.head.y, '#facc15', 16, 150)
          this.fx.spawnPopup(
            train.head.x,
            train.head.y - 26,
            this.labels?.popupCloseCall ?? 'CLOSE CALL! +250',
            '#fde047',
            1.25,
          )
          this._emitState('CLOSE_CALL')
        }
      }

      if (train.finished) {
        if (train.kind !== 'CROSS') {
          this._handleTrainDelivered(train)
        }
        this.trains.splice(i, 1)
      }
    }

    this._checkCollisions()
  }

  private _updateSpawners(dt: number): void {
    const waveSpeed = 148 + Math.min(82, (this.wave - 1) * 16)
    const telegraphDur = Math.max(2.0, 2.8 - (this.wave - 1) * 0.14)

    this._mainSpawnTimer -= dt
    if (this._mainSpawnTimer <= 0) {
      const entryBusy =
        this.telegraphs.some((tg) => tg.kind !== 'CROSS') ||
        this.trains.some((t) => t.segment === 'MAIN' && t.distance < 150)

      if (!entryBusy) {
        const kind = Math.random() < 0.5 ? 'BLUE' : 'AMBER'
        const express = this.wave >= 2 && Math.random() < 0.28
        this.telegraphs.push({
          kind,
          express,
          initialSegment: 'MAIN',
          speed: express ? waveSpeed * 1.28 : waveSpeed,
          carCount: express ? 2 : 3,
          duration: telegraphDur,
          remaining: telegraphDur,
        })
        this._mainSpawnTimer = Math.max(2.6, 4.9 - (this.wave - 1) * 0.32)
      } else {
        this._mainSpawnTimer = 0.8
      }
    }

    this._crossSpawnTimer -= dt
    if (this._crossSpawnTimer <= 0) {
      const crossBusy =
        this.trains.some((t) => t.kind === 'CROSS') ||
        this.telegraphs.some((tg) => tg.kind === 'CROSS')

      if (!crossBusy) {
        const dir = Math.random() < 0.5 ? 'CROSS_EW' : 'CROSS_WE'
        this.telegraphs.push({
          kind: 'CROSS',
          express: false,
          initialSegment: dir,
          speed: 205 + Math.min(60, (this.wave - 1) * 14),
          carCount: 4,
          duration: 2.6,
          remaining: 2.6,
        })
        this._crossSpawnTimer = Math.max(6.2, 11.2 - (this.wave - 1) * 0.75)
      } else {
        this._crossSpawnTimer = 1.5
      }
    }
  }

  private _updateTelegraphs(dt: number): void {
    for (let i = this.telegraphs.length - 1; i >= 0; i -= 1) {
      const tg = this.telegraphs[i]
      tg.remaining -= dt
      if (tg.remaining <= 0) {
        this.trains.push(new Train2D(this.layout, tg))
        this.telegraphs.splice(i, 1)
      }
    }
  }

  private _handleTrainDelivered(train: Train2D): void {
    const branch: BranchName = train.segment === 'RIGHT' ? 'RIGHT' : 'LEFT'
    const matched = branch === train.targetBranch
    const st = STATIONS[branch]
    this.stationFlash[branch] = 1.0
    this.clearedCount += 1

    const nextWave = 1 + Math.floor(this.clearedCount / 5)
    const waveUp = nextWave > this.wave
    this.wave = nextWave

    if (matched) {
      const basePts = train.express ? 150 : 100
      const earned = basePts * this.combo
      this.score += earned
      this.sound.playDeliver(this.combo, true)
      this.fx.spawnBurst(st.x, st.y, st.color, 14, 140)
      this.fx.spawnPopup(
        st.x,
        st.y - 40,
        this.combo > 1 ? `+${earned} (x${this.combo})` : `+${earned}`,
        st.color,
        this.combo >= 3 ? 1.2 : 1.0,
      )
      this.combo = Math.min(5, this.combo + 1)
      this.maxCombo = Math.max(this.maxCombo, this.combo)
    } else {
      this.combo = 1
      this.sound.playDeliver(1, false)
      this.fx.spawnPopup(
        st.x,
        st.y - 40,
        this.labels?.popupWrongStation ?? 'SALAH STASIUN!',
        '#fb923c',
        1.0,
      )
    }

    if (waveUp) {
      const wavePrefix = this.labels?.popupWavePrefix ?? 'WAVE'
      this.fx.spawnPopup(
        600,
        140,
        `${wavePrefix} ${this.wave}!`,
        '#38bdf8',
        1.45,
      )
    }

    this._emitState('DELIVERED')
  }

  private _checkCollisions(): void {
    const collideDistSq = 34 * 34

    for (let i = 0; i < this.trains.length; i += 1) {
      const a = this.trains[i]
      if (a.crashed) continue

      for (let j = i + 1; j < this.trains.length; j += 1) {
        const b = this.trains[j]
        if (b.crashed) continue

        let hitPoint: Point2D | null = null
        for (const ca of a.cars) {
          for (const cb of b.cars) {
            const dx = ca.x - cb.x
            const dy = ca.y - cb.y
            if (dx * dx + dy * dy < collideDistSq) {
              hitPoint = { x: (ca.x + cb.x) * 0.5, y: (ca.y + cb.y) * 0.5 }
              break
            }
          }
          if (hitPoint) break
        }

        if (hitPoint) {
          a.crashed = true
          b.crashed = true
          this.lives = Math.max(0, this.lives - 1)
          this.combo = 1
          this.hitStopTimer = 0.09

          this.sound.playCrash()
          this.fx.spawnCrash(hitPoint.x, hitPoint.y)
          this.fx.spawnPopup(
            hitPoint.x,
            hitPoint.y - 24,
            this.labels?.popupCrash ?? 'TABRAKAN! -1',
            '#ef4444',
            1.35,
          )

          this.trains = this.trains.filter((t) => !t.crashed)

          if (this.lives <= 0) {
            this.state = 'GAME_OVER'
            this._emitState('GAME_OVER')
          } else {
            this._emitState('CRASH')
          }
          return
        }
      }
    }
  }

  private _computeDangerPairs(): Array<[Train2D, Train2D]> {
    const pairs: Array<[Train2D, Train2D]> = []
    const warnDistSq = 152 * 152
    for (let i = 0; i < this.trains.length; i += 1) {
      for (let j = i + 1; j < this.trains.length; j += 1) {
        const a = this.trains[i]
        const b = this.trains[j]
        const dx = a.head.x - b.head.x
        const dy = a.head.y - b.head.y
        if (dx * dx + dy * dy < warnDistSq) {
          pairs.push([a, b])
        }
      }
    }
    return pairs
  }

  render(): void {
    const crossingActive =
      this.trains.some((t) => t.kind === 'CROSS') ||
      this.telegraphs.some((tg) => tg.kind === 'CROSS')

    this.renderer.render({
      time: this.elapsed,
      switchDirection: this.switchDirection,
      signalState: this.signalState,
      trains: this.trains,
      telegraphs: this.telegraphs,
      signalman: this.signalman,
      fx: this.fx,
      crossingActive,
      gateProgress: this.gateProgress,
      stationFlash: this.stationFlash,
      dangerPairs: this._computeDangerPairs(),
      labels: this.labels,
    })
  }

  getSnapshot(lastEvent: string | null = null): GameSnapshot {
    return {
      state: this.state,
      score: this.score,
      clearedCount: this.clearedCount,
      combo: this.combo,
      maxCombo: this.maxCombo,
      wave: this.wave,
      lives: this.lives,
      switchDirection: this.switchDirection,
      signalState: this.signalState,
      lastEvent,
    }
  }

  private _emitState(lastEvent: string | null = null): void {
    this.onStateChange(this.getSnapshot(lastEvent))
  }

  dispose(): void {
    if (this._rafId !== null) {
      window.cancelAnimationFrame(this._rafId)
      this._rafId = null
    }
    this.renderer.dispose()
  }
}
