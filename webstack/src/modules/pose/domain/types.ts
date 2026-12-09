import type { GestureIntent } from '../../control'

export interface NormalizedLandmark {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly visibility?: number
}

export interface PoseFrame {
  readonly landmarks: readonly NormalizedLandmark[]
}

export type ArmElevation = 'raised' | 'lowered' | 'neutral' | 'undetected'

export interface ArmAngles {
  readonly left: number | null
  readonly right: number | null
}

export interface ArmsEvaluation {
  readonly left: ArmElevation
  readonly right: ArmElevation
  readonly angles: ArmAngles
  readonly referenceScale: number
}

export type PoseEvaluationReason =
  'no_pose' | 'neutral_pose' | 'gesture_detected'

export interface PoseEvaluation {
  readonly gesture: GestureIntent | null
  readonly reason: PoseEvaluationReason
  readonly arms: ArmsEvaluation
}

export interface ArmElevationConfig {
  /** Minimum landmark visibility score (0..1) required to trust a pose point. */
  readonly minVisibility: number
  /** Wrist must sit at least this fraction of shoulder width above shoulder to count as raised. */
  readonly raisedMarginRatio: number
  /** Elbow can sit at most this fraction of shoulder width below shoulder when raised. */
  readonly elbowRaisedToleranceRatio: number
  /** Wrist must sit at least this fraction of shoulder width below shoulder to count as lowered. */
  readonly loweredMarginRatio: number
  /** Wrist must sit at least this fraction of shoulder width below elbow when lowered. */
  readonly wristBelowElbowRatio: number
  /** Swap anatomical left/right if the camera feed is pre-mirrored before inference. */
  readonly mirrorAnatomy: boolean
}

export interface PoseClassifierConfig {
  readonly arm: Partial<ArmElevationConfig>
}

export interface GestureStabilizerConfig {
  /** Consecutive matching frames needed before committing a non-null gesture. */
  readonly confirmFrames: number
  /** Consecutive null frames needed before clearing an active gesture. */
  readonly clearFrames: number
}

export interface StabilizerSnapshot {
  readonly stableGesture: GestureIntent | null
  readonly candidateGesture: GestureIntent | null
  /** Normalized 0..1 progress toward committing or holding the current gesture. */
  readonly holdProgress: number
}
