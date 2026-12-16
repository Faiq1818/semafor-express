import type {
  CommandDecision,
  ExecutableTrainAction,
  GestureIntent,
  ValidationMode,
} from '../control'
import type {
  SessionErrorCode,
  VoiceErrorCode,
  VoiceUnavailableReasonCode,
} from '../i18n'
import type { PoseEvaluation } from '../pose/domain'
import type { PoseComputeDelegate, PoseDetectionResult } from '../pose/port'
import type {
  OnDeviceSpeechStatus,
  VoiceAdapterStatus,
  VoiceReading,
} from '../voice'

export type SessionStatus = 'idle' | 'loading' | 'running' | 'error'

export interface SessionSnapshot {
  readonly status: SessionStatus
  readonly errorCode: SessionErrorCode | null
  readonly errorDetail: string | null
  readonly validationMode: ValidationMode
  readonly rawGesture: GestureIntent | null
  readonly candidateGesture: GestureIntent | null
  readonly stableGesture: GestureIntent | null
  readonly holdProgress: number
  readonly poseEvaluation: PoseEvaluation | null
  readonly voiceReading: VoiceReading | null
  readonly voiceAdapterKind: string
  readonly voiceAvailable: boolean
  readonly voiceSpeechLang: string
  readonly voiceStatus: VoiceAdapterStatus
  readonly voiceErrorCode: VoiceErrorCode | null
  readonly voiceUnavailableCode: VoiceUnavailableReasonCode | null
  readonly voiceOnDeviceStatus: OnDeviceSpeechStatus
  readonly voiceProcessingLocally: boolean
  readonly decision: CommandDecision
  /** Non-null only on the edge frame when a newly accepted action should fire. */
  readonly dispatchedAction: ExecutableTrainAction | null
  readonly poseDelegate: PoseComputeDelegate | null
  readonly inferenceTimeMs: number
  readonly timestampMs: number
}

export interface FrameTelemetry {
  readonly detection: PoseDetectionResult
  readonly snapshot: SessionSnapshot
}
