import type {
  CommandDecision,
  ExecutableTrainAction,
  GestureIntent,
  ValidationMode,
} from '../control'
import type { PoseEvaluation } from '../pose/domain'
import type { PoseDetectionResult } from '../pose/port'
import type { VoiceAdapterStatus, VoiceReading } from '../voice'

export type SessionStatus = 'idle' | 'loading' | 'running' | 'error'

export interface SessionSnapshot {
  readonly status: SessionStatus
  readonly errorMessage: string | null
  readonly validationMode: ValidationMode
  readonly rawGesture: GestureIntent | null
  readonly candidateGesture: GestureIntent | null
  readonly stableGesture: GestureIntent | null
  readonly holdProgress: number
  readonly poseEvaluation: PoseEvaluation | null
  readonly voiceReading: VoiceReading | null
  readonly voiceAdapterKind: string
  readonly voiceAvailable: boolean
  readonly voiceStatus: VoiceAdapterStatus
  readonly voiceErrorMessage: string | null
  readonly voiceUnavailableReason: string | null
  readonly decision: CommandDecision
  /** Non-null only on the edge frame when a newly accepted action should fire. */
  readonly dispatchedAction: ExecutableTrainAction | null
  readonly inferenceTimeMs: number
  readonly timestampMs: number
}

export interface FrameTelemetry {
  readonly detection: PoseDetectionResult
  readonly snapshot: SessionSnapshot
}
