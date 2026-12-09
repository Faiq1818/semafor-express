import { useCallback, useEffect, useRef, useState } from 'react'
import type { LivePoseInput, SemaphoreCommand } from '#/game'
import { validateCommand } from '#/modules/control'
import type { ValidationMode } from '#/modules/control'
import {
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
import { createNoopVoiceRecognizer } from '#/modules/voice'

const TARGET_INFERENCE_FPS = 15
const MIN_INFERENCE_INTERVAL_MS = 1000 / TARGET_INFERENCE_FPS
const DEFAULT_VALIDATION_MODE: ValidationMode = 'pose_only'

function createIdleSnapshot(validationMode: ValidationMode): SessionSnapshot {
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
    voiceAdapterKind: 'noop',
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
}

export interface UseTrainControlResult {
  readonly videoRef: React.RefObject<HTMLVideoElement | null>
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>
  readonly snapshot: SessionSnapshot
  readonly start: () => Promise<void>
  readonly stop: () => void
  readonly setValidationMode: (mode: ValidationMode) => void
}

/**
 * Composition root binding MediaPipePoseDetector + NoopVoiceRecognizer +
 * TrainControlSession + webcam/canvas lifecycle, pushing translated outputs
 * to the game engine through `GamePoseSink` callbacks.
 */
export function useTrainControl(sink?: GamePoseSink): UseTrainControlResult {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sinkRef = useRef<GamePoseSink | undefined>(sink)
  sinkRef.current = sink

  const sessionRef = useRef<TrainControlSession<HTMLVideoElement> | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const isActiveRef = useRef(false)
  const lastVideoTimeRef = useRef(-1)
  const lastInferenceAtRef = useRef(0)
  const validationModeRef = useRef<ValidationMode>(DEFAULT_VALIDATION_MODE)

  const [snapshot, setSnapshot] = useState<SessionSnapshot>(() =>
    createIdleSnapshot(DEFAULT_VALIDATION_MODE),
  )

  const stopLoop = useCallback(() => {
    isActiveRef.current = false
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
    lastVideoTimeRef.current = -1
    lastInferenceAtRef.current = 0
  }, [])

  const stop = useCallback(() => {
    stopLoop()
    sessionRef.current?.stopVoice()
    sessionRef.current?.reset()
    stopWebcamStream(videoRef.current, streamRef.current)
    streamRef.current = null
    if (canvasRef.current) {
      clearPoseOverlay(canvasRef.current)
    }
    sinkRef.current?.onCameraStop?.()
    setSnapshot(createIdleSnapshot(validationModeRef.current))
  }, [stopLoop])

  const setValidationMode = useCallback((mode: ValidationMode) => {
    validationModeRef.current = mode
    if (sessionRef.current) {
      setSnapshot(sessionRef.current.setValidationMode(mode))
      return
    }
    setSnapshot((prev) => ({
      ...prev,
      validationMode: mode,
      decision: validateCommand(
        {
          gesture: prev.stableGesture,
          voice: prev.voiceReading?.keyword ?? null,
        },
        mode,
      ),
    }))
  }, [])

  const start = useCallback(async () => {
    if (isActiveRef.current) {
      return
    }

    const video = videoRef.current
    if (!video) {
      return
    }

    setSnapshot((prev) => ({
      ...prev,
      status: 'loading',
      errorMessage: null,
    }))

    try {
      sessionRef.current ??= createTrainControlSession({
        poseDetector: createMediaPipePoseDetector(),
        voiceRecognizer: createNoopVoiceRecognizer(),
        initialValidationMode: validationModeRef.current,
      })

      const [stream] = await Promise.all([
        startWebcamStream(video),
        sessionRef.current.init(),
      ])

      streamRef.current = stream
      await sessionRef.current.startVoice()

      isActiveRef.current = true
      setSnapshot(sessionRef.current.getSnapshot())

      const tick = (nowMs: number) => {
        if (!isActiveRef.current) {
          return
        }

        const currentVideo = videoRef.current
        const currentCanvas = canvasRef.current
        const session = sessionRef.current

        if (
          currentVideo &&
          session &&
          currentVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          currentVideo.videoWidth > 0 &&
          currentVideo.videoHeight > 0 &&
          currentVideo.currentTime !== lastVideoTimeRef.current &&
          nowMs - lastInferenceAtRef.current >= MIN_INFERENCE_INTERVAL_MS
        ) {
          lastVideoTimeRef.current = currentVideo.currentTime
          lastInferenceAtRef.current = nowMs

          const { detection, snapshot: nextSnapshot } = session.processFrame(
            currentVideo,
            nowMs,
          )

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
      stopLoop()
      stopWebcamStream(videoRef.current, streamRef.current)
      streamRef.current = null
      sinkRef.current?.onCameraStop?.()
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal memulai kamera atau MediaPipe.'
      setSnapshot({
        ...createIdleSnapshot(validationModeRef.current),
        status: 'error',
        errorMessage: message,
      })
    }
  }, [stopLoop])

  useEffect(() => {
    return () => {
      stopLoop()
      stopWebcamStream(videoRef.current, streamRef.current)
      streamRef.current = null
      sessionRef.current?.dispose()
      sessionRef.current = null
      sinkRef.current?.onCameraStop?.()
    }
  }, [stopLoop])

  return {
    videoRef,
    canvasRef,
    snapshot,
    start,
    stop,
    setValidationMode,
  }
}
