import { validateCommand } from '../control'
import type {
  ExecutableTrainAction,
  GestureIntent,
  ValidationMode,
  VoiceKeyword,
} from '../control'
import type { VoiceLexicon } from '../i18n'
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
  installLocalVoicePack: () => Promise<boolean>
  setVoiceLexicon: (lexicon: VoiceLexicon) => SessionSnapshot
  setVoiceCustomAliases: (
    aliases: Readonly<Record<string, VoiceKeyword>>,
  ) => void
  subscribeVoice: (listener: VoiceListener) => () => void
  subscribeVoiceStatus: (listener: VoiceStatusListener) => () => void
  setValidationMode: (mode: ValidationMode) => SessionSnapshot
  processFrame: (frame: TFrame, timestampMs: number) => FrameTelemetry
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
    errorCode: null,
    errorDetail: null,
    validationMode,
    rawGesture: null,
    candidateGesture: null,
    stableGesture: null,
    holdProgress: 0,
    poseEvaluation: null,
    voiceReading: null,
    voiceAdapterKind: voice.kind,
    voiceAvailable: voice.available,
    voiceSpeechLang: voice.getSpeechLang(),
    voiceStatus: voice.getStatus(),
    voiceErrorCode: voice.getErrorCode(),
    voiceUnavailableCode: voice.unavailableReasonCode,
    voiceOnDeviceStatus: voice.getOnDeviceStatus(),
    voiceProcessingLocally: voice.isProcessingLocally(),
    decision: validateCommand({ gesture: null, voice: null }, validationMode),
    dispatchedAction: null,
    poseDelegate: null,
    inferenceTimeMs: 0,
    timestampMs: 0,
  }
}

/**
 * Orchestrates Pose/External Gesture + Voice + Command Validation strictly
 * through injected ports. Uses typed error codes (zero hardcoded UI copy).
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
    | 'voiceSpeechLang'
    | 'voiceStatus'
    | 'voiceErrorCode'
    | 'voiceUnavailableCode'
    | 'voiceOnDeviceStatus'
    | 'voiceProcessingLocally'
  > => ({
    voiceAdapterKind: deps.voiceRecognizer.kind,
    voiceAvailable: deps.voiceRecognizer.available,
    voiceSpeechLang: deps.voiceRecognizer.getSpeechLang(),
    voiceStatus: deps.voiceRecognizer.getStatus(),
    voiceErrorCode: deps.voiceRecognizer.getErrorCode(),
    voiceUnavailableCode: deps.voiceRecognizer.unavailableReasonCode,
    voiceOnDeviceStatus: deps.voiceRecognizer.getOnDeviceStatus(),
    voiceProcessingLocally: deps.voiceRecognizer.isProcessingLocally(),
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
        errorCode: null,
        errorDetail: null,
      }
      try {
        await Promise.all([
          deps.poseDetector.init(),
          deps.voiceRecognizer.init(),
        ])
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          poseDelegate: deps.poseDetector.getActiveDelegate?.() ?? null,
          status: 'running',
          errorCode: null,
          errorDetail: null,
        }
      } catch (error: unknown) {
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          status: 'error',
          errorCode: 'session_init_failed',
          errorDetail: error instanceof Error ? error.message : null,
        }
        throw error
      }
    },

    async initPose() {
      snapshot = {
        ...snapshot,
        ...syncVoiceMeta(),
        status: 'loading',
        errorCode: null,
        errorDetail: null,
      }
      try {
        await deps.poseDetector.init()
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          poseDelegate: deps.poseDetector.getActiveDelegate?.() ?? null,
          status: 'running',
          errorCode: null,
          errorDetail: null,
        }
      } catch (error: unknown) {
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          status: 'error',
          errorCode: 'pose_init_failed',
          errorDetail: error instanceof Error ? error.message : null,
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

    async installLocalVoicePack() {
      const installed = await deps.voiceRecognizer.installLocalPack()
      snapshot = { ...snapshot, ...syncVoiceMeta() }
      return installed
    },

    setVoiceLexicon(lexicon) {
      deps.voiceRecognizer.setLexicon(lexicon)
      snapshot = { ...snapshot, ...syncVoiceMeta(), voiceReading: null }
      return snapshot
    },

    setVoiceCustomAliases(aliases) {
      deps.voiceRecognizer.setCustomAliases(aliases)
    },

    subscribeVoice(listener) {
      return deps.voiceRecognizer.subscribe(listener)
    },

    subscribeVoiceStatus(listener) {
      return deps.voiceRecognizer.subscribeStatus((voiceStatus, voiceError) => {
        snapshot = {
          ...snapshot,
          ...syncVoiceMeta(),
          voiceStatus,
          voiceErrorCode: voiceError,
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
        errorCode: null,
        errorDetail: null,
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
        poseDelegate: deps.poseDetector.getActiveDelegate?.() ?? null,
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
        errorCode: null,
        errorDetail: null,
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
