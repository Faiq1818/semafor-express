import type { PoseEvaluation, PoseFrame } from './domain'

export interface PoseDetectionResult {
  readonly pose: PoseFrame | null
  readonly evaluation: PoseEvaluation
  readonly inferenceTimeMs: number
}

export type PoseComputeDelegate = 'GPU' | 'CPU'

/**
 * Port interface for pose detection backends. Keeps the session controller
 * independent from MediaPipe or browser-specific video elements.
 */
export interface PoseDetectorPort<TFrame = HTMLVideoElement> {
  init: () => Promise<void>
  detect: (frame: TFrame, timestampMs: number) => PoseDetectionResult
  getActiveDelegate?: () => PoseComputeDelegate | null
  dispose: () => void
}
