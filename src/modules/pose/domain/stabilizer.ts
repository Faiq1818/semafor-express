import type { GestureIntent } from '../../control'
import type { GestureStabilizerConfig, StabilizerSnapshot } from './types'

export const DEFAULT_GESTURE_STABILIZER_CONFIG: GestureStabilizerConfig = {
  confirmFrames: 4,
  clearFrames: 2,
}

export interface GestureStabilizer {
  update: (rawGesture: GestureIntent | null) => StabilizerSnapshot
  getSnapshot: () => StabilizerSnapshot
  reset: () => void
}

/**
 * Consecutive-frame debounce filter that suppresses single-frame jitter and
 * exposes normalized `holdProgress` (0..1) for live avatar feedback.
 */
export function createGestureStabilizer(
  overrides?: Partial<GestureStabilizerConfig>,
): GestureStabilizer {
  const confirmFrames = Math.max(
    1,
    overrides?.confirmFrames ?? DEFAULT_GESTURE_STABILIZER_CONFIG.confirmFrames,
  )
  const clearFrames = Math.max(
    1,
    overrides?.clearFrames ?? DEFAULT_GESTURE_STABILIZER_CONFIG.clearFrames,
  )

  let stableGesture: GestureIntent | null = null
  let candidateGesture: GestureIntent | null = null
  let candidateStreak = 0

  const buildSnapshot = (): StabilizerSnapshot => {
    if (candidateGesture !== null) {
      return {
        stableGesture,
        candidateGesture,
        holdProgress: Math.min(1, candidateStreak / confirmFrames),
      }
    }

    return {
      stableGesture,
      candidateGesture: stableGesture,
      holdProgress: stableGesture !== null ? 1 : 0,
    }
  }

  return {
    update(rawGesture) {
      if (rawGesture === stableGesture) {
        candidateGesture = null
        candidateStreak = 0
        return buildSnapshot()
      }

      if (rawGesture === candidateGesture) {
        candidateStreak += 1
      } else {
        candidateGesture = rawGesture
        candidateStreak = 1
      }

      const requiredFrames =
        candidateGesture === null ? clearFrames : confirmFrames

      if (candidateStreak >= requiredFrames) {
        stableGesture = candidateGesture
        candidateGesture = null
        candidateStreak = 0
      }

      return buildSnapshot()
    },

    getSnapshot() {
      return buildSnapshot()
    },

    reset() {
      stableGesture = null
      candidateGesture = null
      candidateStreak = 0
    },
  }
}
