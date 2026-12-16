import { useCallback, useEffect, useRef, useState } from 'react'
import type { LivePoseInput, SemaphoreCommand } from '#/game'
import { validateCommand } from '#/modules/control'
import type {
  GestureIntent,
  GestureSource,
  ValidationMode,
  VoiceKeyword,
} from '#/modules/control'
import { ID_VOICE_LEXICON } from '#/modules/i18n'
import type { SessionErrorCode, VoiceLexicon } from '#/modules/i18n'
import { createKeyboardHoldTracker, mapKeyToGesture } from '#/modules/keyboard'
import {
  CameraStreamError,
  clearPoseOverlay,
  createMediaPipePoseDetector,
  drawPoseOverlay,
  startWebcamStream,
  stopWebcamStream,
} from '#/modules/pose'
import type { MediaPipeDelegate, PoseComputeDelegate } from '#/modules/pose'
import {
  createTrainControlSession,
  toGameCommand,
  toGameLivePoseInput,
} from '#/modules/session'
import type { SessionSnapshot, TrainControlSession } from '#/modules/session'
import {
  CALIBRATION_KEYWORDS,
  checkOnDeviceSpeechSupport,
  clearCalibrationProfile,
  computeAverageNoiseFloor,
  createBestVoiceRecognizer,
  createMicLevelMeter,
  detectWebSpeechSupport,
  evaluateMicHealth,
  extractCalibrationToken,
  loadCalibrationProfile,
  saveCalibrationProfile,
} from '#/modules/voice'
import type {
  BrowserVersionInfo,
  VoiceCalibrationProfile,
  VoiceSupportReport,
} from '#/modules/voice'

const TARGET_INFERENCE_FPS = 15
const MIN_INFERENCE_INTERVAL_MS = 1000 / TARGET_INFERENCE_FPS
const NOISE_CALIBRATION_DURATION_MS = 1200
const CALIBRATION_STEP_COOLDOWN_MS = 350

export type CalibrationPhase = 'idle' | 'noise' | 'word' | 'done'

export interface VoiceCalibrationState {
  readonly phase: CalibrationPhase
  readonly stepIndex: number
  readonly totalSteps: number
  readonly targetKeyword: VoiceKeyword | null
  readonly profile: VoiceCalibrationProfile | null
}

function createIdleSnapshot(
  validationMode: ValidationMode,
  support: VoiceSupportReport,
  lexicon: VoiceLexicon,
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
    voiceAdapterKind: support.supported ? 'web-speech' : 'noop',
    voiceAvailable: support.supported,
    voiceSpeechLang: support.supported ? lexicon.speechLang : '',
    voiceStatus: support.supported ? 'idle' : 'unavailable',
    voiceErrorCode: null,
    voiceUnavailableCode: support.reasonCode,
    voiceOnDeviceStatus: 'unsupported',
    voiceProcessingLocally: false,
    decision: validateCommand({ gesture: null, voice: null }, validationMode),
    dispatchedAction: null,
    poseDelegate: null,
    inferenceTimeMs: 0,
    timestampMs: 0,
  }
}

export interface TrainControlTelemetrySink {
  readonly onPoseFrame?: (data: {
    readonly inferenceTimeMs: number
    readonly timestampMs: number
    readonly delegate: PoseComputeDelegate | null
  }) => void
  readonly onVoiceMatch?: (data: {
    readonly latencyMs: number
    readonly readingTimestampMs: number
    readonly isLocal: boolean
  }) => void
  readonly onCommandDispatched?: (data: {
    readonly command: SemaphoreCommand
    readonly inputStartMs: number
    readonly dispatchedAtMs: number
  }) => void
}

export interface GamePoseSink {
  readonly onLivePose?: (input: LivePoseInput) => void
  readonly onCommand?: (command: SemaphoreCommand) => void
  readonly onCameraStop?: () => void
  readonly voiceLexicon?: VoiceLexicon
  readonly poseDelegate?: MediaPipeDelegate
  readonly telemetry?: TrainControlTelemetrySink
}

export interface UseTrainControlResult {
  readonly videoRef: React.RefObject<HTMLVideoElement | null>
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>
  readonly snapshot: SessionSnapshot
  readonly browserInfo: BrowserVersionInfo
  readonly gestureSource: GestureSource
  readonly voiceEnabled: boolean
  readonly micLevel: number
  readonly calibration: VoiceCalibrationState
  readonly setGestureSource: (source: GestureSource) => Promise<void>
  readonly setVoiceEnabled: (enabled: boolean) => Promise<void>
  readonly installLocalVoicePack: () => Promise<boolean>
  readonly startPose: () => Promise<void>
  readonly stopPose: () => void
  readonly startCalibration: () => Promise<void>
  readonly skipCalibrationWord: () => void
  readonly cancelCalibration: () => void
  readonly dismissCalibrationDone: () => void
  readonly resetCalibration: () => void
}

/**
 * Composition root coordinating mutually exclusive gesture sources
 * (`keyboard` vs `pose`), independent `voiceEnabled` toggle, live locale-aware
 * voice lexicon updates, and optional 2-step voice calibration.
 */
export function useTrainControl(sink?: GamePoseSink): UseTrainControlResult {
  const activeLexicon = sink?.voiceLexicon ?? ID_VOICE_LEXICON
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sinkRef = useRef<GamePoseSink | undefined>(sink)
  sinkRef.current = sink
  const lexiconRef = useRef<VoiceLexicon>(activeLexicon)
  lexiconRef.current = activeLexicon

  const voiceSupportRef = useRef<VoiceSupportReport | null>(null)
  voiceSupportRef.current ??= detectWebSpeechSupport()

  const sessionRef = useRef<TrainControlSession<HTMLVideoElement> | null>(null)
  const holdTrackerRef = useRef(createKeyboardHoldTracker())
  const micMeterRef = useRef(createMicLevelMeter())
  const voiceUnsubscribeRef = useRef<(() => void) | null>(null)
  const voiceStatusUnsubscribeRef = useRef<(() => void) | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const isPoseLoopActiveRef = useRef(false)
  const lastVideoTimeRef = useRef(-1)
  const lastInferenceAtRef = useRef(0)
  const poseCandidateGestureRef = useRef<GestureIntent | null>(null)
  const poseCandidateStartedAtRef = useRef<number | null>(null)
  const lastKeyGestureRef = useRef<GestureIntent | null>(null)
  const lastKeyStartedAtRef = useRef<number | null>(null)

  const gestureSourceRef = useRef<GestureSource>('keyboard')
  const voiceEnabledRef = useRef(false)

  // Calibration runtime refs
  const calPhaseRef = useRef<CalibrationPhase>('idle')
  const calStepIndexRef = useRef(0)
  const calTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const calNoiseSamplesRef = useRef<Array<number>>([])
  const calNoiseFloorRef = useRef(0)
  const calPeakSpeechRef = useRef(0)
  const calAliasesRef = useRef<Record<string, VoiceKeyword>>({})
  const calLastCaptureAtRef = useRef(0)

  const [gestureSource, setGestureSourceState] =
    useState<GestureSource>('keyboard')
  const [voiceEnabled, setVoiceEnabledState] = useState(false)
  const [micLevel, setMicLevel] = useState(0)
  const [snapshot, setSnapshot] = useState<SessionSnapshot>(() =>
    createIdleSnapshot('pose_only', voiceSupportRef.current!, activeLexicon),
  )
  const [calibration, setCalibration] = useState<VoiceCalibrationState>(() => ({
    phase: 'idle',
    stepIndex: 0,
    totalSteps: CALIBRATION_KEYWORDS.length,
    targetKeyword: null,
    profile: loadCalibrationProfile(activeLexicon.locale),
  }))

  const isCalibrating = () =>
    calPhaseRef.current === 'noise' || calPhaseRef.current === 'word'

  const clearCalibrationTimer = useCallback(() => {
    if (calTimerRef.current !== null) {
      clearTimeout(calTimerRef.current)
      calTimerRef.current = null
    }
  }, [])

  const ensureSession =
    useCallback((): TrainControlSession<HTMLVideoElement> => {
      if (!sessionRef.current) {
        const savedProfile = loadCalibrationProfile(lexiconRef.current.locale)
        const preferredDelegate = sinkRef.current?.poseDelegate
        sessionRef.current = createTrainControlSession({
          poseDetector: createMediaPipePoseDetector(
            preferredDelegate
              ? { mediapipe: { delegate: preferredDelegate } }
              : undefined,
          ),
          voiceRecognizer: createBestVoiceRecognizer({
            webSpeech: {
              lexicon: lexiconRef.current,
              customAliases: savedProfile?.customAliases,
            },
          }),
          initialValidationMode: voiceEnabledRef.current
            ? 'strict'
            : 'pose_only',
        })
      }
      return sessionRef.current
    }, [])

  const finalizeCalibration = useCallback(() => {
    clearCalibrationTimer()
    const profile: VoiceCalibrationProfile = {
      locale: lexiconRef.current.locale,
      noiseFloor: calNoiseFloorRef.current,
      micHealth: evaluateMicHealth(
        calNoiseFloorRef.current,
        calPeakSpeechRef.current,
      ),
      customAliases: { ...calAliasesRef.current },
      updatedAt: Date.now(),
    }

    saveCalibrationProfile(profile)
    sessionRef.current?.setVoiceCustomAliases(profile.customAliases)

    calPhaseRef.current = 'done'
    calStepIndexRef.current = CALIBRATION_KEYWORDS.length
    setCalibration({
      phase: 'done',
      stepIndex: CALIBRATION_KEYWORDS.length,
      totalSteps: CALIBRATION_KEYWORDS.length,
      targetKeyword: null,
      profile,
    })
  }, [clearCalibrationTimer])

  const advanceCalibrationStep = useCallback(() => {
    const nextIdx = calStepIndexRef.current + 1
    if (nextIdx >= CALIBRATION_KEYWORDS.length) {
      finalizeCalibration()
      return
    }
    calStepIndexRef.current = nextIdx
    setCalibration((prev) => ({
      ...prev,
      phase: 'word',
      stepIndex: nextIdx,
      targetKeyword: CALIBRATION_KEYWORDS[nextIdx],
    }))
  }, [finalizeCalibration])

  // Sync live voice recognition language, fuzzy lexicon, and saved calibration on locale switch.
  useEffect(() => {
    const saved = loadCalibrationProfile(activeLexicon.locale)
    clearCalibrationTimer()
    calPhaseRef.current = 'idle'
    calStepIndexRef.current = 0
    setCalibration({
      phase: 'idle',
      stepIndex: 0,
      totalSteps: CALIBRATION_KEYWORDS.length,
      targetKeyword: null,
      profile: saved,
    })

    if (sessionRef.current) {
      sessionRef.current.setVoiceCustomAliases(saved?.customAliases ?? {})
      setSnapshot(sessionRef.current.setVoiceLexicon(activeLexicon))
      return
    }
    setSnapshot((prev) => ({
      ...prev,
      voiceSpeechLang: prev.voiceAvailable ? activeLexicon.speechLang : '',
    }))

    const ctor = voiceSupportRef.current?.constructor ?? null
    if (ctor) {
      let cancelled = false
      void checkOnDeviceSpeechSupport(ctor, activeLexicon.speechLang).then(
        (onDeviceStatus) => {
          if (cancelled || sessionRef.current) {
            return
          }
          setSnapshot((prev) => ({
            ...prev,
            voiceOnDeviceStatus: onDeviceStatus,
            voiceProcessingLocally: onDeviceStatus === 'available',
          }))
        },
      )
      return () => {
        cancelled = true
      }
    }
  }, [activeLexicon, clearCalibrationTimer])

  const evaluateKeyboardGesture = useCallback(
    (gesture: GestureIntent | null, timestampMs: number) => {
      const session = ensureSession()
      const next = session.processExternalGesture(gesture, timestampMs)

      if (voiceEnabledRef.current) {
        sinkRef.current?.onLivePose?.(toGameLivePoseInput(next))
      }

      if (next.dispatchedAction !== null && !isCalibrating()) {
        const command = toGameCommand(next.dispatchedAction)
        const dispatchedAtMs = performance.now()
        const keyStartMs = lastKeyStartedAtRef.current ?? timestampMs
        const voiceReading = next.voiceReading
        const voiceStartMs =
          voiceEnabledRef.current &&
          voiceReading !== null &&
          voiceReading.latencyMs !== null
            ? voiceReading.timestampMs - voiceReading.latencyMs
            : null
        const inputStartMs =
          voiceStartMs !== null
            ? Math.max(keyStartMs, voiceStartMs)
            : keyStartMs

        sinkRef.current?.telemetry?.onCommandDispatched?.({
          command,
          inputStartMs,
          dispatchedAtMs,
        })
        sinkRef.current?.onCommand?.(command)
      }

      setSnapshot(next)
    },
    [ensureSession],
  )

  const stopPoseLoop = useCallback(() => {
    isPoseLoopActiveRef.current = false
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
    lastVideoTimeRef.current = -1
    lastInferenceAtRef.current = 0
    poseCandidateGestureRef.current = null
    poseCandidateStartedAtRef.current = null
  }, [])

  const stopPoseOnly = useCallback(() => {
    stopPoseLoop()
    stopWebcamStream(videoRef.current, streamRef.current)
    streamRef.current = null
    if (canvasRef.current) {
      clearPoseOverlay(canvasRef.current)
    }
    sinkRef.current?.onCameraStop?.()

    if (sessionRef.current) {
      const next = sessionRef.current.processExternalGesture(
        null,
        performance.now(),
      )
      setSnapshot({
        ...next,
        status: 'idle',
        errorCode: null,
        errorDetail: null,
      })
    } else {
      setSnapshot(
        createIdleSnapshot(
          voiceEnabledRef.current ? 'strict' : 'pose_only',
          voiceSupportRef.current!,
          lexiconRef.current,
        ),
      )
    }
  }, [stopPoseLoop])

  const startPose = useCallback(async () => {
    if (isPoseLoopActiveRef.current) {
      return
    }

    const video = videoRef.current
    if (!video) {
      return
    }

    holdTrackerRef.current.clear()
    gestureSourceRef.current = 'pose'
    setGestureSourceState('pose')

    setSnapshot((prev) => ({
      ...prev,
      status: 'loading',
      errorCode: null,
      errorDetail: null,
    }))

    try {
      const session = ensureSession()
      session.setValidationMode(
        voiceEnabledRef.current ? 'strict' : 'pose_only',
      )

      const [stream] = await Promise.all([
        startWebcamStream(video),
        session.initPose(),
      ])

      streamRef.current = stream

      if (voiceEnabledRef.current) {
        try {
          await session.initVoice()
          await session.startVoice()
        } catch {
          // Keep pose tracking running even if microphone startup fails.
        }
      }

      isPoseLoopActiveRef.current = true
      setSnapshot(session.getSnapshot())

      const tick = (nowMs: number) => {
        if (!isPoseLoopActiveRef.current) {
          return
        }

        const currentVideo = videoRef.current
        const currentCanvas = canvasRef.current
        const currentSession = sessionRef.current

        if (
          currentVideo &&
          currentSession &&
          currentVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          currentVideo.videoWidth > 0 &&
          currentVideo.videoHeight > 0 &&
          currentVideo.currentTime !== lastVideoTimeRef.current &&
          nowMs - lastInferenceAtRef.current >= MIN_INFERENCE_INTERVAL_MS
        ) {
          lastVideoTimeRef.current = currentVideo.currentTime
          lastInferenceAtRef.current = nowMs

          const detectStartedAtMs = performance.now()
          const { detection, snapshot: nextSnapshot } =
            currentSession.processFrame(currentVideo, nowMs)

          sinkRef.current?.telemetry?.onPoseFrame?.({
            inferenceTimeMs: detection.inferenceTimeMs,
            timestampMs: nowMs,
            delegate: nextSnapshot.poseDelegate,
          })

          const observedGesture =
            nextSnapshot.candidateGesture ?? nextSnapshot.stableGesture
          if (observedGesture !== poseCandidateGestureRef.current) {
            poseCandidateGestureRef.current = observedGesture
            poseCandidateStartedAtRef.current =
              observedGesture !== null ? detectStartedAtMs : null
          }

          if (currentCanvas) {
            if (
              currentCanvas.width !== currentVideo.videoWidth ||
              currentCanvas.height !== currentVideo.videoHeight
            ) {
              currentCanvas.width = currentVideo.videoWidth
              currentCanvas.height = currentVideo.videoHeight
            }
            drawPoseOverlay(
              currentCanvas,
              detection.pose,
              detection.evaluation,
              nextSnapshot.decision,
            )
          }

          sinkRef.current?.onLivePose?.(toGameLivePoseInput(nextSnapshot))
          if (nextSnapshot.dispatchedAction !== null && !isCalibrating()) {
            const command = toGameCommand(nextSnapshot.dispatchedAction)
            const dispatchedAtMs = performance.now()
            const poseStartMs =
              poseCandidateStartedAtRef.current ?? detectStartedAtMs
            const voiceReading = nextSnapshot.voiceReading
            const voiceStartMs =
              voiceEnabledRef.current &&
              voiceReading !== null &&
              voiceReading.latencyMs !== null
                ? voiceReading.timestampMs - voiceReading.latencyMs
                : null
            const inputStartMs =
              voiceStartMs !== null
                ? Math.max(poseStartMs, voiceStartMs)
                : poseStartMs

            sinkRef.current?.telemetry?.onCommandDispatched?.({
              command,
              inputStartMs,
              dispatchedAtMs,
            })
            sinkRef.current?.onCommand?.(command)
          }

          setSnapshot(nextSnapshot)
        }

        rafIdRef.current = requestAnimationFrame(tick)
      }

      rafIdRef.current = requestAnimationFrame(tick)
    } catch (error: unknown) {
      stopPoseLoop()
      stopWebcamStream(videoRef.current, streamRef.current)
      streamRef.current = null
      sinkRef.current?.onCameraStop?.()

      const errorCode: SessionErrorCode =
        error instanceof CameraStreamError
          ? error.code
          : 'camera_or_mediapipe_failed'
      const errorDetail =
        error instanceof CameraStreamError
          ? null
          : error instanceof Error
            ? error.message
            : null

      setSnapshot((prev) => ({
        ...prev,
        status: 'error',
        errorCode,
        errorDetail,
      }))
    }
  }, [ensureSession, stopPoseLoop])

  const stopPose = useCallback(() => {
    stopPoseOnly()
  }, [stopPoseOnly])

  const setGestureSource = useCallback(
    async (nextSource: GestureSource) => {
      if (nextSource === 'keyboard') {
        gestureSourceRef.current = 'keyboard'
        setGestureSourceState('keyboard')
        holdTrackerRef.current.clear()
        stopPoseOnly()
        return
      }

      await startPose()
    },
    [startPose, stopPoseOnly],
  )

  const setVoiceEnabled = useCallback(
    async (enabled: boolean) => {
      if (enabled && !voiceSupportRef.current?.supported) {
        return
      }

      const session = ensureSession()
      voiceEnabledRef.current = enabled
      setVoiceEnabledState(enabled)

      const nextMode: ValidationMode = enabled ? 'strict' : 'pose_only'
      session.setValidationMode(nextMode)

      if (enabled) {
        voiceUnsubscribeRef.current?.()
        voiceUnsubscribeRef.current = session.subscribeVoice((reading) => {
          if (calPhaseRef.current === 'word') {
            setSnapshot((prev) => ({
              ...prev,
              voiceReading: reading,
            }))
            const nowMs = reading.timestampMs
            if (
              nowMs - calLastCaptureAtRef.current <
              CALIBRATION_STEP_COOLDOWN_MS
            ) {
              return
            }

            const targetKeyword = CALIBRATION_KEYWORDS[calStepIndexRef.current]
            const token = extractCalibrationToken(reading.rawTranscript)
            const shouldCapture =
              token !== null &&
              (reading.isFinal || reading.keyword === targetKeyword)

            if (shouldCapture) {
              calLastCaptureAtRef.current = nowMs
              calAliasesRef.current[token] = targetKeyword
              advanceCalibrationStep()
            }
            return
          }

          if (
            reading.keyword !== null &&
            reading.latencyMs !== null &&
            !isCalibrating()
          ) {
            sinkRef.current?.telemetry?.onVoiceMatch?.({
              latencyMs: reading.latencyMs,
              readingTimestampMs: reading.timestampMs,
              isLocal: session.getSnapshot().voiceProcessingLocally,
            })
          }

          if (gestureSourceRef.current === 'keyboard') {
            evaluateKeyboardGesture(
              holdTrackerRef.current.getActiveGesture(),
              reading.timestampMs,
            )
          } else if (!isPoseLoopActiveRef.current) {
            setSnapshot((prev) => ({
              ...prev,
              voiceReading: reading,
            }))
          }
        })

        voiceStatusUnsubscribeRef.current?.()
        voiceStatusUnsubscribeRef.current = session.subscribeVoiceStatus(() => {
          setSnapshot(session.getSnapshot())
        })

        try {
          await session.initVoice()
          await session.startVoice()
        } catch {
          // Surface voice error via snapshot without interrupting gesture source.
        }
        void micMeterRef.current.start((level) => {
          setMicLevel(level)
          if (calPhaseRef.current === 'noise') {
            calNoiseSamplesRef.current.push(level)
          } else if (calPhaseRef.current === 'word') {
            if (level > calPeakSpeechRef.current) {
              calPeakSpeechRef.current = level
            }
          }
        })
        setSnapshot(session.getSnapshot())
      } else {
        clearCalibrationTimer()
        if (isCalibrating()) {
          calPhaseRef.current = 'idle'
          calStepIndexRef.current = 0
          setCalibration((prev) => ({
            ...prev,
            phase: 'idle',
            stepIndex: 0,
            targetKeyword: null,
          }))
        }
        voiceUnsubscribeRef.current?.()
        voiceUnsubscribeRef.current = null
        voiceStatusUnsubscribeRef.current?.()
        voiceStatusUnsubscribeRef.current = null
        micMeterRef.current.stop()
        setMicLevel(0)
        session.stopVoice()
        if (gestureSourceRef.current === 'keyboard') {
          sinkRef.current?.onCameraStop?.()
        }
        setSnapshot(session.getSnapshot())
      }
    },
    [
      advanceCalibrationStep,
      clearCalibrationTimer,
      ensureSession,
      evaluateKeyboardGesture,
    ],
  )

  const startCalibration = useCallback(async () => {
    if (!voiceSupportRef.current?.supported) {
      return
    }

    if (!voiceEnabledRef.current) {
      await setVoiceEnabled(true)
    }

    clearCalibrationTimer()
    calNoiseSamplesRef.current = []
    calNoiseFloorRef.current = 0
    calPeakSpeechRef.current = 0
    calAliasesRef.current = {}
    calLastCaptureAtRef.current = 0
    calPhaseRef.current = 'noise'
    calStepIndexRef.current = 0

    setCalibration((prev) => ({
      ...prev,
      phase: 'noise',
      stepIndex: 0,
      targetKeyword: null,
    }))

    calTimerRef.current = setTimeout(() => {
      calTimerRef.current = null
      calNoiseFloorRef.current = computeAverageNoiseFloor(
        calNoiseSamplesRef.current,
      )
      calPhaseRef.current = 'word'
      calStepIndexRef.current = 0
      calLastCaptureAtRef.current = performance.now()
      setCalibration((prev) => ({
        ...prev,
        phase: 'word',
        stepIndex: 0,
        targetKeyword: CALIBRATION_KEYWORDS[0],
      }))
    }, NOISE_CALIBRATION_DURATION_MS)
  }, [clearCalibrationTimer, setVoiceEnabled])

  const skipCalibrationWord = useCallback(() => {
    if (calPhaseRef.current !== 'word') {
      return
    }
    advanceCalibrationStep()
  }, [advanceCalibrationStep])

  const cancelCalibration = useCallback(() => {
    clearCalibrationTimer()
    calPhaseRef.current = 'idle'
    calStepIndexRef.current = 0
    setCalibration((prev) => ({
      ...prev,
      phase: 'idle',
      stepIndex: 0,
      targetKeyword: null,
    }))
  }, [clearCalibrationTimer])

  const dismissCalibrationDone = useCallback(() => {
    calPhaseRef.current = 'idle'
    setCalibration((prev) => ({
      ...prev,
      phase: 'idle',
      targetKeyword: null,
    }))
  }, [])

  const resetCalibration = useCallback(() => {
    clearCalibrationTimer()
    clearCalibrationProfile(lexiconRef.current.locale)
    sessionRef.current?.setVoiceCustomAliases({})
    calPhaseRef.current = 'idle'
    calStepIndexRef.current = 0
    setCalibration({
      phase: 'idle',
      stepIndex: 0,
      totalSteps: CALIBRATION_KEYWORDS.length,
      targetKeyword: null,
      profile: null,
    })
  }, [clearCalibrationTimer])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gestureSourceRef.current !== 'keyboard') {
        return
      }
      if (e.repeat || !mapKeyToGesture(e.key)) {
        return
      }
      const nowMs = performance.now()
      const active = holdTrackerRef.current.press(e.key)
      if (active !== lastKeyGestureRef.current) {
        lastKeyGestureRef.current = active
        lastKeyStartedAtRef.current = active !== null ? nowMs : null
      }
      evaluateKeyboardGesture(active, nowMs)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (gestureSourceRef.current !== 'keyboard') {
        return
      }
      if (!mapKeyToGesture(e.key)) {
        return
      }
      const nowMs = performance.now()
      const active = holdTrackerRef.current.release(e.key)
      if (active !== lastKeyGestureRef.current) {
        lastKeyGestureRef.current = active
        lastKeyStartedAtRef.current = active !== null ? nowMs : null
      }
      evaluateKeyboardGesture(active, nowMs)
    }

    const onBlur = () => {
      if (gestureSourceRef.current !== 'keyboard') {
        return
      }
      if (holdTrackerRef.current.getActiveGesture() !== null) {
        holdTrackerRef.current.clear()
        lastKeyGestureRef.current = null
        lastKeyStartedAtRef.current = null
        evaluateKeyboardGesture(null, performance.now())
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [evaluateKeyboardGesture])

  useEffect(() => {
    return () => {
      clearCalibrationTimer()
      voiceUnsubscribeRef.current?.()
      voiceUnsubscribeRef.current = null
      voiceStatusUnsubscribeRef.current?.()
      voiceStatusUnsubscribeRef.current = null
      micMeterRef.current.stop()
      stopPoseLoop()
      stopWebcamStream(videoRef.current, streamRef.current)
      streamRef.current = null
      sessionRef.current?.dispose()
      sessionRef.current = null
      sinkRef.current?.onCameraStop?.()
    }
  }, [clearCalibrationTimer, stopPoseLoop])

  const installLocalVoicePack = useCallback(async (): Promise<boolean> => {
    const session = ensureSession()
    const installed = await session.installLocalVoicePack()
    setSnapshot(session.getSnapshot())
    return installed
  }, [ensureSession])

  return {
    videoRef,
    canvasRef,
    snapshot,
    browserInfo: voiceSupportRef.current.browser,
    gestureSource,
    voiceEnabled,
    micLevel,
    calibration,
    setGestureSource,
    setVoiceEnabled,
    installLocalVoicePack,
    startPose,
    stopPose,
    startCalibration,
    skipCalibrationWord,
    cancelCalibration,
    dismissCalibrationDone,
    resetCalibration,
  }
}
