import { validateCommand } from '../control'
import type {
  ExecutableTrainAction,
  GestureIntent,
  ValidationMode,
} from '../control'
import { createGestureStabilizer } from '../pose/domain'
import type { GestureStabilizer } from '../pose/domain'
import type { PoseDetectorPort } from '../pose/port'
import type {
  VoiceListener,
  VoiceRecognizerPort,
  VoiceStatusListener,
} from '../voice'
import type { FrameTelemetry, SessionSnapshot } from './types'

export interface TrainControlSessionDependencies<TFrame> {
  readonly poseDetector: PoseDetectorPort<TFrame>
  readonly voiceRecognizer: VoiceRecognizerPort
  readonly stabilizer?: GestureStabilizer
  readonly initialValidationMode?: ValidationMode
}

export interface TrainControlSession<TFrame> {
  init: () => Promise<void>
  initPose: () => Promise<void>
  initVoice: () => Promise<void>
  startVoice: () => Promise<void>
  stopVoice: () => void
  subscribeVoice: (listener: VoiceListener) => () => void
  subscribeVoiceStatus: (listener: VoiceStatusListener) => () => void
  setValidationMode: (mode: ValidationMode) => SessionSnapshot
  processFrame: (frame: TFrame, timestampMs: number) => FrameTelemetry
  /**
   * Evaluates an external gesture source (such as keyboard hold) through the
   * exact same voice lookup, Rule-5 validator, and edge-trigger pipeline
   * without running MediaPipe pose inference.
   */
  processExternalGesture: (
    gesture: GestureIntent | null,
    timestampMs: number,
  ) => SessionSnapshot
  getSnapshot: () => SessionSnapshot
  reset: () => void
  dispose: () => void
}

function createInitialSnapshot(
  voice: VoiceRecognizerPort,
  validationMode: ValidationMode,
): SessionSnapshot {
  return {
    status: 'idle',
    errorMessage: null,
    validationMode,
    rawGesture: null,
    candidateGesture: null,
    stableGesture: null,
    holdProgress: 0,
    poseEvaluation: null,
    voiceReading: null,
    voiceAdapterKind: voice.kind,
    voiceAvailable: voice.available,
    voiceStatus: voice.getStatus(),
    voiceErrorMessage: voice.getErrorMessage(),
    voiceUnavailableReason: voice.unavailableReason,
    decision: validateCommand({ gesture: null, voice: null }, validationMode),
    dispatchedAction: null,
    inferenceTimeMs: 0,
    timestampMs: 0,
  }
}

/**
 * Orchestrates Pose/External Gesture + Voice + Command Validation strictly
 * through injected ports. Contains zero knowledge of MediaPipe, Web Speech API,
 * DOM, React, or GameEngine2D.
 */
export function createTrainControlSession<TFrame>(
  deps: TrainControlSessionDependencies<TFrame>,
): TrainControlSession<TFrame> {
  const stabilizer = deps.stabilizer ?? createGestureStabilizer()
  let validationMode: ValidationMode = deps.initialValidationMode ?? 'strict'
  let lastDispatchedAction: ExecutableTrainAction | null = null
  let snapshot = createInitialSnapshot(deps.voiceRecognizer, validationMode)

  const syncVoiceMeta = (): Pick<
    SessionSnapshot,
    | 'voiceAdapterKind'
    | 'voiceAvailable'
    | 'voiceStatus'
    | 'voiceErrorMessage'
    | 'voiceUnavailableReason'
  > => ({
    voiceAdapterKind: deps.voiceRecognizer.kind,
    voiceAvailable: deps.voiceRecognizer.available,
    voiceStatus: deps.voiceRecognizer.getStatus(),
    voiceErrorMessage: deps.voiceRecognizer.getErrorMessage(),
    voiceUnavailableReason: deps.voiceRecognizer.unavailableReason,
  })

  const evaluateAndDispatch = (
    stableGesture: GestureIntent | null,
    timestampMs: number,
  ) => {
    const voiceReading = deps.voiceRecognizer.getLatestReading(timestampMs)
    const decision = validateCommand(
      {
        gesture: stableGesture,
        voice: voiceReading?.keyword ?? null,
      },
      validationMode,
    )

    let dispatchedAction: ExecutableTrainAction | null = null
    if (decision.status === 'accepted') {
      if (decision.action !== lastDispatchedAction) {
        dispatchedAction = decision.action
        lastDispatchedAction = decision.action
      }
    } else {
      lastDispatchedAction = null
    }

    return { voiceReading, decision, dispatchedAction }
  }

  return {
    async init() {
      snapshot = {
        ...snapshot,
        ...syncVoiceMeta(),
        status: 'loading',
        errorMessage: null,
      }
      try {
        await Promise.all([
          deps.poseDetector.init(),
          deps.voiceRecognizer.init(),
        ])
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          status: 'running',
          errorMessage: null,
        }
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Gagal menginisialisasi modul pose atau suara.'
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          status: 'error',
          errorMessage: message,
        }
        throw error
      }
    },

    async initPose() {
      snapshot = {
        ...snapshot,
        ...syncVoiceMeta(),
        status: 'loading',
        errorMessage: null,
      }
      try {
        await deps.poseDetector.init()
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          status: 'running',
          errorMessage: null,
        }
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Gagal menginisialisasi model MediaPipe Pose.'
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          status: 'error',
          errorMessage: message,
        }
        throw error
      }
    },

    async initVoice() {
      await deps.voiceRecognizer.init()
      snapshot = { ...snapshot, ...syncVoiceMeta() }
    },

    async startVoice() {
      await deps.voiceRecognizer.start()
      snapshot = { ...snapshot, ...syncVoiceMeta() }
    },

    stopVoice() {
      deps.voiceRecognizer.stop()
      snapshot = { ...snapshot, ...syncVoiceMeta(), voiceReading: null }
    },

    subscribeVoice(listener) {
      return deps.voiceRecognizer.subscribe(listener)
    },

    subscribeVoiceStatus(listener) {
      return deps.voiceRecognizer.subscribeStatus((voiceStatus, voiceError) => {
        snapshot = {
          ...snapshot,
          voiceStatus,
          voiceErrorMessage: voiceError,
        }
        listener(voiceStatus, voiceError)
      })
    },

    setValidationMode(mode) {
      validationMode = mode
      lastDispatchedAction = null
      const decision = validateCommand(
        {
          gesture: snapshot.stableGesture,
          voice: snapshot.voiceReading?.keyword ?? null,
        },
        validationMode,
      )
      snapshot = {
        ...snapshot,
        ...syncVoiceMeta(),
        validationMode,
        decision,
        dispatchedAction: null,
      }
      return snapshot
    },

    processFrame(frame, timestampMs) {
      const detection = deps.poseDetector.detect(frame, timestampMs)
      const rawGesture = detection.evaluation.gesture
      const stabilized = stabilizer.update(rawGesture)
      const { voiceReading, decision, dispatchedAction } = evaluateAndDispatch(
        stabilized.stableGesture,
        timestampMs,
      )

      snapshot = {
        status: 'running',
        errorMessage: null,
        validationMode,
        rawGesture,
        candidateGesture: stabilized.candidateGesture,
        stableGesture: stabilized.stableGesture,
        holdProgress: stabilized.holdProgress,
        poseEvaluation: detection.evaluation,
        voiceReading,
        ...syncVoiceMeta(),
        decision,
        dispatchedAction,
        inferenceTimeMs: detection.inferenceTimeMs,
        timestampMs,
      }

      return { detection, snapshot }
    },

    processExternalGesture(gesture, timestampMs) {
      const { voiceReading, decision, dispatchedAction } = evaluateAndDispatch(
        gesture,
        timestampMs,
      )

      snapshot = {
        ...snapshot,
        ...syncVoiceMeta(),
        errorMessage: null,
        validationMode,
        rawGesture: gesture,
        candidateGesture: gesture,
        stableGesture: gesture,
        holdProgress: gesture !== null ? 1 : 0,
        poseEvaluation: null,
        voiceReading,
        decision,
        dispatchedAction,
        inferenceTimeMs: 0,
        timestampMs,
      }

      return snapshot
    },

    getSnapshot() {
      return snapshot
    },

    reset() {
      stabilizer.reset()
      lastDispatchedAction = null
      snapshot = createInitialSnapshot(deps.voiceRecognizer, validationMode)
    },

    dispose() {
      deps.voiceRecognizer.stop()
      deps.voiceRecognizer.dispose()
      deps.poseDetector.dispose()
      stabilizer.reset()
      lastDispatchedAction = null
      snapshot = createInitialSnapshot(deps.voiceRecognizer, validationMode)
    },
  }
}
