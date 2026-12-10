import { evaluateArms } from './arm-elevation'
import type {
  ArmsEvaluation,
  PoseClassifierConfig,
  PoseEvaluation,
  PoseFrame,
} from './types'

export interface ClassifyPoseOptions {
  readonly config?: Partial<PoseClassifierConfig>
  /** Optional pre-computed arm evaluation to avoid redundant work. */
  readonly precomputedArms?: ArmsEvaluation
}

/**
 * Classifies upper-body pose aligned with the signalman sprites:
 * - Both arms raised  -> `start` (GO, kirinaikkanannaik.png)
 * - Both arms lowered -> `stop` (STOP, kiriturunkananturun.png)
 * - Left arm raised   -> `turn_left` (LEFT, kiriturunkanannaik.png)
 * - Right arm raised  -> `turn_right` (RIGHT, kiriturunkanannaik.png flipped)
 */
export function classifyPose(
  pose: PoseFrame | null,
  options?: ClassifyPoseOptions,
): PoseEvaluation {
  const arms =
    options?.precomputedArms ?? evaluateArms(pose, options?.config?.arm)

  if (!pose) {
    return {
      gesture: null,
      reason: 'no_pose',
      arms,
    }
  }

  if (arms.left === 'raised' && arms.right === 'raised') {
    return {
      gesture: 'start',
      reason: 'gesture_detected',
      arms,
    }
  }

  if (arms.left === 'lowered' && arms.right === 'lowered') {
    return {
      gesture: 'stop',
      reason: 'gesture_detected',
      arms,
    }
  }

  if (arms.left === 'raised' && arms.right !== 'raised') {
    return {
      gesture: 'turn_left',
      reason: 'gesture_detected',
      arms,
    }
  }

  if (arms.right === 'raised' && arms.left !== 'raised') {
    return {
      gesture: 'turn_right',
      reason: 'gesture_detected',
      arms,
    }
  }

  return {
    gesture: null,
    reason: 'neutral_pose',
    arms,
  }
}
