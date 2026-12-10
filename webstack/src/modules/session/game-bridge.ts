import type { ActivePose, LivePoseInput, SemaphoreCommand } from '../../game'
import type { ExecutableTrainAction, GestureIntent } from '../control'
import type { SessionSnapshot } from './types'

const GESTURE_TO_GAME_POSE: Readonly<Record<GestureIntent, SemaphoreCommand>> =
  {
    turn_left: 'LEFT',
    turn_right: 'RIGHT',
    stop: 'STOP',
    start: 'GO',
  }

const ACTION_TO_GAME_COMMAND: Readonly<
  Record<ExecutableTrainAction, SemaphoreCommand>
> = {
  move_left: 'LEFT',
  move_right: 'RIGHT',
  stop_train: 'STOP',
  start_train: 'GO',
}

export function toGameActivePose(gesture: GestureIntent | null): ActivePose {
  return gesture ? GESTURE_TO_GAME_POSE[gesture] : 'NEUTRAL'
}

export function toGameCommand(action: ExecutableTrainAction): SemaphoreCommand {
  return ACTION_TO_GAME_COMMAND[action]
}

/**
 * Translates a session snapshot into the `GameEngine2D.setLivePose()` contract.
 * Uses the candidate gesture while holding so the signalman avatar and progress
 * ring respond immediately to player motion.
 */
export function toGameLivePoseInput(snapshot: SessionSnapshot): LivePoseInput {
  const displayGesture = snapshot.candidateGesture ?? snapshot.stableGesture
  return {
    activePose: toGameActivePose(displayGesture),
    holdProgress: snapshot.holdProgress,
    angles: snapshot.poseEvaluation?.arms.angles ?? null,
  }
}
