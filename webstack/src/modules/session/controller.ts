import { validateCommand } from '../control'
import type { ExecutableTrainAction, ValidationMode } from '../control'
import { createGestureStabilizer } from '../pose/domain'
import type { GestureStabilizer } from '../pose/domain'
import type { PoseDetectorPort } from '../pose/port'
import type { VoiceRecognizerPort } from '../voice'
import type { FrameTelemetry, SessionSnapshot } from './types'

export interface TrainControlSessionDependencies<TFrame> {
  readonly poseDetector: PoseDetectorPort<TFrame>
  readonly voiceRecognizer: VoiceRecognizerPort
  readonly stabilizer?: GestureStabilizer
  readonly initialValidationMode?: ValidationMode
}

export interface TrainControlSession<TFrame> {
  init: () => Promise<void>
  startVoice: () => Promise<void>
  stopVoice: () => void
  setValidationMode: (mode: ValidationMode) => SessionSnapshot
  processFrame: (frame: TFrame, timestampMs: number) => FrameTelemetry
  getSnapshot: () => SessionSnapshot
  reset: () => void
  dispose: () => void
}

function createInitialSnapshot(
  voiceAdapterKind: string,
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
    voiceAdapterKind,
    decision: validateCommand({ gesture: null, voice: null }, validationMode),
    dispatchedAction: null,
    inferenceTimeMs: 0,
    timestampMs: 0,
  }
}

/**
 * Orchestrates Pose + Voice + Command Validation strictly through injected ports.
 * Contains zero knowledge of MediaPipe, DOM, React, or GameEngine2D.
 */
export function createTrainControlSession<TFrame>(
  deps: TrainControlSessionDependencies<TFrame>,
): TrainControlSession<TFrame> {
  const stabilizer = deps.stabilizer ?? createGestureStabilizer()
  let validationMode: ValidationMode = deps.initialValidationMode ?? 'strict'
  let lastDispatchedAction: ExecutableTrainAction | null = null
  let snapshot = createInitialSnapshot(
    deps.voiceRecognizer.kind,
    validationMode,
  )

  return {
    async init() {
      snapshot = { ...snapshot, status: 'loading', errorMessage: null }
      try {
        await Promise.all([
          deps.poseDetector.init(),
          deps.voiceRecognizer.init(),
        ])
        snapshot = { ...snapshot, status: 'running', errorMessage: null }
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Gagal menginisialisasi modul pose atau suara.'
        snapshot = { ...snapshot, status: 'error', errorMessage: message }
        throw error
      }
    },

    async startVoice() {
      await deps.voiceRecognizer.start()
    },

    stopVoice() {
      deps.voiceRecognizer.stop()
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
      const voiceReading = deps.voiceRecognizer.getLatestReading()
      const decision = validateCommand(
        {
          gesture: stabilized.stableGesture,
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
        voiceAdapterKind: deps.voiceRecognizer.kind,
        decision,
        dispatchedAction,
        inferenceTimeMs: detection.inferenceTimeMs,
        timestampMs,
      }

      return { detection, snapshot }
    },

    getSnapshot() {
      return snapshot
    },

    reset() {
      stabilizer.reset()
      lastDispatchedAction = null
      snapshot = createInitialSnapshot(
        deps.voiceRecognizer.kind,
        validationMode,
      )
    },

    dispose() {
      deps.voiceRecognizer.stop()
      deps.voiceRecognizer.dispose()
      deps.poseDetector.dispose()
      stabilizer.reset()
      lastDispatchedAction = null
      snapshot = createInitialSnapshot(
        deps.voiceRecognizer.kind,
        validationMode,
      )
    },
  }
}
