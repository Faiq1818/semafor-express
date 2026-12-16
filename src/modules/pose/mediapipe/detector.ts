import { FilesetResolver } from '@mediapipe/tasks-vision'
import { classifyPose, evaluateArms } from '../domain'
import type { PoseClassifierConfig } from '../domain'
import type { PoseDetectorPort } from '../port'
import { DEFAULT_MEDIAPIPE_POSE_CONFIG } from './config'
import type { MediaPipePoseConfig } from './config'
import { createPoseLandmarkerAdapter } from './pose-landmarker'
import type { PoseLandmarkerAdapter } from './pose-landmarker'

export interface MediaPipePoseDetectorOptions {
  readonly mediapipe?: Partial<MediaPipePoseConfig>
  readonly classifier?: Partial<PoseClassifierConfig>
}

/**
 * Lightweight single-model MediaPipe Pose detector using `pose_landmarker_lite`.
 * Enforces strictly increasing timestamps as required by MediaPipe VIDEO mode.
 */
export function createMediaPipePoseDetector(
  options?: MediaPipePoseDetectorOptions,
): PoseDetectorPort<HTMLVideoElement> {
  const config: MediaPipePoseConfig = {
    ...DEFAULT_MEDIAPIPE_POSE_CONFIG,
    ...options?.mediapipe,
  }

  let poseAdapter: PoseLandmarkerAdapter | null = null
  let initPromise: Promise<void> | null = null
  let lastTimestampMs = 0

  return {
    async init() {
      if (poseAdapter) {
        return
      }

      initPromise ??= (async () => {
        const fileset = await FilesetResolver.forVisionTasks(config.wasmRoot)
        poseAdapter = await createPoseLandmarkerAdapter(fileset, config)
      })().catch((error: unknown) => {
        initPromise = null
        throw error
      })

      await initPromise
    },

    detect(video, timestampMs) {
      if (!poseAdapter) {
        throw new Error(
          'MediaPipePoseDetector.detect() called before init() completed.',
        )
      }

      const startMs = performance.now()
      const safeTimestampMs = Math.max(timestampMs, lastTimestampMs + 1)
      lastTimestampMs = safeTimestampMs

      const pose = poseAdapter.detect(video, safeTimestampMs)
      const arms = evaluateArms(pose, options?.classifier?.arm)
      const evaluation = classifyPose(pose, {
        config: options?.classifier,
        precomputedArms: arms,
      })

      return {
        pose,
        evaluation,
        inferenceTimeMs: performance.now() - startMs,
      }
    },

    getActiveDelegate() {
      return poseAdapter?.activeDelegate ?? null
    },

    dispose() {
      poseAdapter?.close()
      poseAdapter = null
      initPromise = null
      lastTimestampMs = 0
    },
  }
}
