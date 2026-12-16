import { PoseLandmarker } from '@mediapipe/tasks-vision'
import type { PoseLandmarkerOptions } from '@mediapipe/tasks-vision'
import type { PoseFrame } from '../domain'
import type { MediaPipeDelegate, MediaPipePoseConfig } from './config'

type VisionFileset = Parameters<typeof PoseLandmarker.createFromOptions>[0]

export interface PoseLandmarkerAdapter {
  readonly activeDelegate: MediaPipeDelegate
  detect: (video: HTMLVideoElement, timestampMs: number) => PoseFrame | null
  close: () => void
}

function buildOptions(
  config: MediaPipePoseConfig,
  delegate: MediaPipeDelegate,
): PoseLandmarkerOptions {
  return {
    baseOptions: {
      modelAssetPath: config.poseModelUrl,
      delegate,
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    outputSegmentationMasks: false,
    minPoseDetectionConfidence: config.minPoseDetectionConfidence,
    minPosePresenceConfidence: config.minPosePresenceConfidence,
    minTrackingConfidence: config.minPoseTrackingConfidence,
  }
}

export async function createPoseLandmarkerAdapter(
  fileset: VisionFileset,
  config: MediaPipePoseConfig,
): Promise<PoseLandmarkerAdapter> {
  let landmarker: PoseLandmarker
  let activeDelegate: MediaPipeDelegate = config.delegate

  try {
    landmarker = await PoseLandmarker.createFromOptions(
      fileset,
      buildOptions(config, config.delegate),
    )
  } catch (error) {
    if (config.delegate === 'CPU') {
      throw error
    }
    activeDelegate = 'CPU'
    landmarker = await PoseLandmarker.createFromOptions(
      fileset,
      buildOptions(config, 'CPU'),
    )
  }

  return {
    activeDelegate,
    detect(video, timestampMs) {
      const result = landmarker.detectForVideo(video, timestampMs)
      if (result.landmarks.length === 0 || result.landmarks[0].length === 0) {
        return null
      }
      return { landmarks: result.landmarks[0] }
    },
    close() {
      landmarker.close()
    },
  }
}
