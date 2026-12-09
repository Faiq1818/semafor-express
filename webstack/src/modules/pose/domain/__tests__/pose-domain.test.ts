import { describe, expect, it } from 'vitest'
import {
  POSE_LANDMARK,
  classifyPose,
  createGestureStabilizer,
  evaluateArms,
} from '../index'
import type { NormalizedLandmark, PoseFrame } from '../index'

type ArmFixtureState = 'raised' | 'lowered' | 'neutral' | 'hidden'

function makePoint(
  x: number,
  y: number,
  visibility = 0.95,
): NormalizedLandmark {
  return { x, y, z: 0, visibility }
}

function makePoseFrame(
  leftArm: ArmFixtureState,
  rightArm: ArmFixtureState,
): PoseFrame {
  const landmarks: NormalizedLandmark[] = Array.from({ length: 33 }, () =>
    makePoint(0.5, 0.5, 0.9),
  )

  landmarks[POSE_LANDMARK.LEFT_SHOULDER] = makePoint(0.62, 0.45)
  landmarks[POSE_LANDMARK.RIGHT_SHOULDER] = makePoint(0.38, 0.45)

  const assignArm = (side: 'left' | 'right', state: ArmFixtureState): void => {
    const elbowIdx =
      side === 'left' ? POSE_LANDMARK.LEFT_ELBOW : POSE_LANDMARK.RIGHT_ELBOW
    const wristIdx =
      side === 'left' ? POSE_LANDMARK.LEFT_WRIST : POSE_LANDMARK.RIGHT_WRIST
    const baseX = side === 'left' ? 0.72 : 0.28

    if (state === 'raised') {
      landmarks[elbowIdx] = makePoint(baseX, 0.36)
      landmarks[wristIdx] = makePoint(baseX, 0.2)
    } else if (state === 'lowered') {
      landmarks[elbowIdx] = makePoint(baseX, 0.6)
      landmarks[wristIdx] = makePoint(baseX, 0.76)
    } else if (state === 'neutral') {
      landmarks[elbowIdx] = makePoint(baseX, 0.54)
      landmarks[wristIdx] = makePoint(baseX, 0.48)
    } else {
      landmarks[elbowIdx] = makePoint(baseX, 0.5, 0.1)
      landmarks[wristIdx] = makePoint(baseX, 0.5, 0.1)
    }
  }

  assignArm('left', leftArm)
  assignArm('right', rightArm)

  return { landmarks }
}

describe('classifyPose (aligned with signalman sprites)', () => {
  it('detects turn_left when only left arm is raised', () => {
    const result = classifyPose(makePoseFrame('raised', 'lowered'))
    expect(result.gesture).toBe('turn_left')
    expect(result.reason).toBe('gesture_detected')
  })

  it('detects turn_right when only right arm is raised', () => {
    const result = classifyPose(makePoseFrame('lowered', 'raised'))
    expect(result.gesture).toBe('turn_right')
    expect(result.reason).toBe('gesture_detected')
  })

  it('detects start (GO) when both arms are raised', () => {
    const result = classifyPose(makePoseFrame('raised', 'raised'))
    expect(result.gesture).toBe('start')
    expect(result.reason).toBe('gesture_detected')
  })

  it('detects stop (STOP) when both arms are lowered', () => {
    const result = classifyPose(makePoseFrame('lowered', 'lowered'))
    expect(result.gesture).toBe('stop')
    expect(result.reason).toBe('gesture_detected')
  })

  it('returns neutral_pose when arms are in neutral dead-zone', () => {
    const result = classifyPose(makePoseFrame('neutral', 'neutral'))
    expect(result.gesture).toBeNull()
    expect(result.reason).toBe('neutral_pose')
  })

  it('returns no_pose when pose frame is null', () => {
    const result = classifyPose(null)
    expect(result.gesture).toBeNull()
    expect(result.reason).toBe('no_pose')
  })

  it('computes non-null arm angles for visible landmarks and null when hidden', () => {
    const visibleArms = evaluateArms(makePoseFrame('raised', 'lowered'))
    expect(visibleArms.angles.left).not.toBeNull()
    expect(visibleArms.angles.right).not.toBeNull()

    const hiddenArms = evaluateArms(makePoseFrame('hidden', 'hidden'))
    expect(hiddenArms.left).toBe('undetected')
    expect(hiddenArms.angles.left).toBeNull()
  })

  it('supports mirrorAnatomy option for pre-mirrored feeds', () => {
    const result = classifyPose(makePoseFrame('raised', 'lowered'), {
      config: { arm: { mirrorAnatomy: true } },
    })
    expect(result.gesture).toBe('turn_right')
  })
})

describe('createGestureStabilizer', () => {
  it('tracks holdProgress smoothly and commits after confirmFrames', () => {
    const stabilizer = createGestureStabilizer({
      confirmFrames: 4,
      clearFrames: 2,
    })

    expect(stabilizer.update('turn_left')).toEqual({
      stableGesture: null,
      candidateGesture: 'turn_left',
      holdProgress: 0.25,
    })
    expect(stabilizer.update('turn_left')).toEqual({
      stableGesture: null,
      candidateGesture: 'turn_left',
      holdProgress: 0.5,
    })
    expect(stabilizer.update('turn_left')).toEqual({
      stableGesture: null,
      candidateGesture: 'turn_left',
      holdProgress: 0.75,
    })
    expect(stabilizer.update('turn_left')).toEqual({
      stableGesture: 'turn_left',
      candidateGesture: 'turn_left',
      holdProgress: 1,
    })

    // Single-frame glitch does not clear stable gesture
    expect(stabilizer.update(null).stableGesture).toBe('turn_left')
    expect(stabilizer.update('turn_left').stableGesture).toBe('turn_left')

    // Two consecutive null frames clear it
    expect(stabilizer.update(null).stableGesture).toBe('turn_left')
    expect(stabilizer.update(null)).toEqual({
      stableGesture: null,
      candidateGesture: null,
      holdProgress: 0,
    })
  })
})
