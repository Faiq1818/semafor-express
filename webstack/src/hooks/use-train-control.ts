import { useCallback, useEffect, useRef, useState } from 'react'
import type { LivePoseInput, SemaphoreCommand } from '#/game'
import { validateCommand } from '#/modules/control'
import type {
  GestureIntent,
  GestureSource,
  ValidationMode,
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
import {
  createTrainControlSession,
  toGameCommand,
  toGameLivePoseInput,
} from '#/modules/session'
import type { SessionSnapshot, TrainControlSession } from '#/modules/session'
import {
  createBestVoiceRecognizer,
  createMicLevelMeter,
  detectWebSpeechSupport,
} from '#/modules/voice'
import type { VoiceSupportReport } from '#/modules/voice'

const TARGET_INFERENCE_FPS = 15
const MIN_INFERENCE_INTERVAL_MS = 1000 / TARGET_INFERENCE_FPS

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
    decision: validateCommand({ gesture: null, voice: null }, validationMode),
    dispatchedAction: null,
    inferenceTimeMs: 0,
    timestampMs: 0,
  }
}

export interface GamePoseSink {
  readonly onLivePose?: (input: LivePoseInput) => void
  readonly onCommand?: (command: SemaphoreCommand) => void
  readonly onCameraStop?: () => void
  readonly voiceLexicon?: VoiceLexicon
}

export interface UseTrainControlResult {
  readonly videoRef: React.RefObject<HTMLVideoElement | null>
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>
  readonly snapshot: SessionSnapshot
  readonly gestureSource: GestureSource
  readonly voiceEnabled: boolean
  readonly micLevel: number
  readonly setGestureSource: (source: GestureSource) => Promise<void>
  readonly setVoiceEnabled: (enabled: boolean) => Promise<void>
  readonly startPose: () => Promise<void>
  readonly stopPose: () => void
}

/**
 * Composition root coordinating mutually exclusive gesture sources
 * (`keyboard` vs `pose`) combined with an independent `voiceEnabled` toggle
 * and live locale-aware voice lexicon updates.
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

  const gestureSourceRef = useRef<GestureSource>('keyboard')
  const voiceEnabledRef = useRef(false)

  const [gestureSource, setGestureSourceState] =
    useState<GestureSource>('keyboard')
  const [voiceEnabled, setVoiceEnabledState] = useState(false)
  const [micLevel, setMicLevel] = useState(0)
  const [snapshot, setSnapshot] = useState<SessionSnapshot>(() =>
    createIdleSnapshot('pose_only', voiceSupportRef.current!, activeLexicon),
  )

  const ensureSession =
    useCallback((): TrainControlSession<HTMLVideoElement> => {
      sessionRef.current ??= createTrainControlSession({
        poseDetector: createMediaPipePoseDetector(),
        voiceRecognizer: createBestVoiceRecognizer({
          webSpeech: { lexicon: lexiconRef.current },
        }),
        initialValidationMode: voiceEnabledRef.current ? 'strict' : 'pose_only',
      })
      return sessionRef.current
    }, [])

  // Sync live voice recognition language & fuzzy lexicon when UI locale changes.
  useEffect(() => {
    if (sessionRef.current) {
      setSnapshot(sessionRef.current.setVoiceLexicon(activeLexicon))
      return
    }
    setSnapshot((prev) => ({
      ...prev,
      voiceSpeechLang: prev.voiceAvailable ? activeLexicon.speechLang : '',
    }))
  }, [activeLexicon])

  const evaluateKeyboardGesture = useCallback(
    (gesture: GestureIntent | null, timestampMs: number) => {
      const session = ensureSession()
      const next = session.processExternalGesture(gesture, timestampMs)

      if (voiceEnabledRef.current) {
        sinkRef.current?.onLivePose?.(toGameLivePoseInput(next))
      }

      if (next.dispatchedAction !== null) {
        sinkRef.current?.onCommand?.(toGameCommand(next.dispatchedAction))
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

          const { detection, snapshot: nextSnapshot } =
            currentSession.processFrame(currentVideo, nowMs)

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
          if (nextSnapshot.dispatchedAction !== null) {
            sinkRef.current?.onCommand?.(
              toGameCommand(nextSnapshot.dispatchedAction),
            )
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
          if (gestureSourceRef.current === 'keyboard') {
            evaluateKeyboardGesture(
              holdTrackerRef.current.getActiveGesture(),
              reading.timestampMs,
            )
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
        void micMeterRef.current.start(setMicLevel)
        setSnapshot(session.getSnapshot())
      } else {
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
    [ensureSession, evaluateKeyboardGesture],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gestureSourceRef.current !== 'keyboard') {
        return
      }
      if (e.repeat || !mapKeyToGesture(e.key)) {
        return
      }
      const active = holdTrackerRef.current.press(e.key)
      evaluateKeyboardGesture(active, performance.now())
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (gestureSourceRef.current !== 'keyboard') {
        return
      }
      if (!mapKeyToGesture(e.key)) {
        return
      }
      const active = holdTrackerRef.current.release(e.key)
      evaluateKeyboardGesture(active, performance.now())
    }

    const onBlur = () => {
      if (gestureSourceRef.current !== 'keyboard') {
        return
      }
      if (holdTrackerRef.current.getActiveGesture() !== null) {
        holdTrackerRef.current.clear()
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
  }, [stopPoseLoop])

  return {
    videoRef,
    canvasRef,
    snapshot,
    gestureSource,
    voiceEnabled,
    micLevel,
    setGestureSource,
    setVoiceEnabled,
    startPose,
    stopPose,
  }
}
