export type MediaPipeDelegate = 'GPU' | 'CPU'

export interface MediaPipePoseConfig {
  readonly wasmRoot: string
  readonly poseModelUrl: string
  readonly delegate: MediaPipeDelegate
  readonly minPoseDetectionConfidence: number
  readonly minPosePresenceConfidence: number
  readonly minPoseTrackingConfidence: number
}

export const DEFAULT_MEDIAPIPE_POSE_CONFIG: MediaPipePoseConfig = {
  wasmRoot: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm',
  poseModelUrl:
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  delegate: 'GPU',
  minPoseDetectionConfidence: 0.5,
  minPosePresenceConfidence: 0.5,
  minPoseTrackingConfidence: 0.5,
}
