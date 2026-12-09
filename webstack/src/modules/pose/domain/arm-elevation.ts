import { POSE_LANDMARK } from './landmarks'
import type {
  ArmElevation,
  ArmElevationConfig,
  ArmsEvaluation,
  NormalizedLandmark,
  PoseFrame,
} from './types'

export const DEFAULT_ARM_ELEVATION_CONFIG: ArmElevationConfig = {
  minVisibility: 0.5,
  raisedMarginRatio: 0.15,
  elbowRaisedToleranceRatio: 0.35,
  loweredMarginRatio: 0.55,
  wristBelowElbowRatio: 0.08,
  mirrorAnatomy: false,
}

const MIN_REFERENCE_SCALE = 0.12
const MAX_REFERENCE_SCALE = 0.5
const FALLBACK_REFERENCE_SCALE = 0.22
const RAD_TO_DEG = 180 / Math.PI

function isVisible(
  landmark: NormalizedLandmark | undefined,
  minVisibility: number,
): landmark is NormalizedLandmark {
  if (!landmark) {
    return false
  }
  return (landmark.visibility ?? 1) >= minVisibility
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function computeReferenceScale(
  leftShoulder: NormalizedLandmark | undefined,
  rightShoulder: NormalizedLandmark | undefined,
  minVisibility: number,
): number {
  if (
    !isVisible(leftShoulder, minVisibility) ||
    !isVisible(rightShoulder, minVisibility)
  ) {
    return FALLBACK_REFERENCE_SCALE
  }

  const shoulderWidth = Math.hypot(
    rightShoulder.x - leftShoulder.x,
    rightShoulder.y - leftShoulder.y,
  )

  return clamp(shoulderWidth, MIN_REFERENCE_SCALE, MAX_REFERENCE_SCALE)
}

function computeArmAngleDeg(
  shoulder: NormalizedLandmark | undefined,
  wrist: NormalizedLandmark | undefined,
  minVisibility: number,
): number | null {
  if (!isVisible(shoulder, minVisibility) || !isVisible(wrist, minVisibility)) {
    return null
  }
  // Mirror x so angles align with the mirrored viewer-facing signalman convention.
  const dx = shoulder.x - wrist.x
  const dy = shoulder.y - wrist.y
  return Math.round(Math.atan2(dy, dx) * RAD_TO_DEG)
}

function evaluateSingleArm(
  shoulder: NormalizedLandmark | undefined,
  elbow: NormalizedLandmark | undefined,
  wrist: NormalizedLandmark | undefined,
  referenceScale: number,
  config: ArmElevationConfig,
): ArmElevation {
  if (
    !isVisible(shoulder, config.minVisibility) ||
    !isVisible(elbow, config.minVisibility) ||
    !isVisible(wrist, config.minVisibility)
  ) {
    return 'undetected'
  }

  // MediaPipe y increases downward: smaller y means higher in the frame.
  const isWristRaised =
    wrist.y < shoulder.y - config.raisedMarginRatio * referenceScale
  const isElbowSupportingRaise =
    elbow.y < shoulder.y + config.elbowRaisedToleranceRatio * referenceScale

  if (isWristRaised && isElbowSupportingRaise) {
    return 'raised'
  }

  const isWristLowered =
    wrist.y > shoulder.y + config.loweredMarginRatio * referenceScale
  const isForearmPointingDown =
    wrist.y > elbow.y + config.wristBelowElbowRatio * referenceScale

  if (isWristLowered && isForearmPointingDown) {
    return 'lowered'
  }

  return 'neutral'
}

export function evaluateArms(
  pose: PoseFrame | null,
  overrides?: Partial<ArmElevationConfig>,
): ArmsEvaluation {
  if (!pose || pose.landmarks.length <= POSE_LANDMARK.RIGHT_WRIST) {
    return {
      left: 'undetected',
      right: 'undetected',
      angles: { left: null, right: null },
      referenceScale: FALLBACK_REFERENCE_SCALE,
    }
  }

  const config: ArmElevationConfig = {
    ...DEFAULT_ARM_ELEVATION_CONFIG,
    ...overrides,
  }

  const landmarks = pose.landmarks
  const leftShoulder = landmarks[POSE_LANDMARK.LEFT_SHOULDER]
  const rightShoulder = landmarks[POSE_LANDMARK.RIGHT_SHOULDER]
  const leftWrist = landmarks[POSE_LANDMARK.LEFT_WRIST]
  const rightWrist = landmarks[POSE_LANDMARK.RIGHT_WRIST]

  const referenceScale = computeReferenceScale(
    leftShoulder,
    rightShoulder,
    config.minVisibility,
  )

  const anatomicalLeft = evaluateSingleArm(
    leftShoulder,
    landmarks[POSE_LANDMARK.LEFT_ELBOW],
    leftWrist,
    referenceScale,
    config,
  )

  const anatomicalRight = evaluateSingleArm(
    rightShoulder,
    landmarks[POSE_LANDMARK.RIGHT_ELBOW],
    rightWrist,
    referenceScale,
    config,
  )

  const leftAngle = computeArmAngleDeg(
    leftShoulder,
    leftWrist,
    config.minVisibility,
  )
  const rightAngle = computeArmAngleDeg(
    rightShoulder,
    rightWrist,
    config.minVisibility,
  )

  if (config.mirrorAnatomy) {
    return {
      left: anatomicalRight,
      right: anatomicalLeft,
      angles: { left: rightAngle, right: leftAngle },
      referenceScale,
    }
  }

  return {
    left: anatomicalLeft,
    right: anatomicalRight,
    angles: { left: leftAngle, right: rightAngle },
    referenceScale,
  }
}
