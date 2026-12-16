export type SwitchDirection = 'LEFT' | 'RIGHT'
export type SignalState = 'GO' | 'STOP'
export type SemaphoreCommand = 'LEFT' | 'RIGHT' | 'STOP' | 'GO'
export type ActivePose = SemaphoreCommand | 'NEUTRAL'
export type GameStatus = 'IDLE' | 'PLAYING' | 'GAME_OVER'
export type SegmentName = 'MAIN' | 'LEFT' | 'RIGHT' | 'CROSS_EW' | 'CROSS_WE'
export type BranchName = 'LEFT' | 'RIGHT'
export type TrainKind = 'BLUE' | 'AMBER' | 'CROSS'

export interface Point2D {
  x: number
  y: number
}

export interface LutPoint extends Point2D {
  dist: number
}

export interface TrackSample extends Point2D {
  angle: number
}

export interface TrackSegment {
  lut: LutPoint[]
  length: number
}

export interface StationConfig {
  x: number
  y: number
  color: string
  dark: string
  label: string
}

export interface TrainPalette {
  body: string
  roof: string
  accent: string
  stripe: string
  target: BranchName | null
  badge: string
}

export interface TrainInitOptions {
  kind?: TrainKind
  express?: boolean
  initialSegment?: SegmentName
  speed?: number
  carCount?: number
}

export interface TelegraphItem {
  kind: TrainKind
  express: boolean
  initialSegment: SegmentName
  speed: number
  carCount: number
  duration: number
  remaining: number
}

export interface LivePoseInput {
  angles?: {
    left: number | null
    right: number | null
  } | null
  activePose?: ActivePose
  holdProgress?: number
}

export interface GameSnapshot {
  state: GameStatus
  score: number
  clearedCount: number
  combo: number
  maxCombo: number
  wave: number
  lives: number
  switchDirection: SwitchDirection
  signalState: SignalState
  lastEvent: string | null
}

export interface GameLabels {
  readonly stationLeft: string
  readonly stationRight: string
  readonly signalStop: string
  readonly signalGo: string
  readonly commandBadges: Readonly<Record<SemaphoreCommand, string>>
  readonly telegraphBlue: string
  readonly telegraphAmber: string
  readonly telegraphCrossLeft: string
  readonly telegraphCrossRight: string
  readonly telegraphExpressLeft: string
  readonly telegraphExpressRight: string
  readonly popupWrongStation: string
  readonly popupCrash: string
  readonly popupCloseCall: string
  readonly popupWavePrefix: string
}

export interface GameEngineOptions {
  onStateChange?: (snapshot: GameSnapshot) => void
  onFrameRendered?: (nowMs: number) => void
  labels?: GameLabels
}
