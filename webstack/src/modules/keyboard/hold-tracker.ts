import type { GestureIntent } from '../control'

const KEY_TO_GESTURE: Readonly<Record<string, GestureIntent>> = {
  a: 'turn_left',
  arrowleft: 'turn_left',
  d: 'turn_right',
  arrowright: 'turn_right',
  s: 'stop',
  arrowdown: 'stop',
  w: 'start',
  arrowup: 'start',
}

export function mapKeyToGesture(key: string): GestureIntent | null {
  return KEY_TO_GESTURE[key.toLowerCase()] ?? null
}

export interface KeyboardHoldTracker {
  press: (key: string) => GestureIntent | null
  release: (key: string) => GestureIntent | null
  getActiveGesture: () => GestureIntent | null
  clear: () => void
}

/**
 * Pure key-hold state tracker preserving press order so overlapping key
 * presses fall back cleanly to any still-held command key on release.
 */
export function createKeyboardHoldTracker(): KeyboardHoldTracker {
  const heldStack: Array<GestureIntent> = []

  const getActiveGesture = (): GestureIntent | null => {
    if (heldStack.length === 0) {
      return null
    }
    return heldStack[heldStack.length - 1]
  }

  return {
    press(key) {
      const gesture = mapKeyToGesture(key)
      if (!gesture) {
        return getActiveGesture()
      }

      const existingIndex = heldStack.indexOf(gesture)
      if (existingIndex !== -1) {
        heldStack.splice(existingIndex, 1)
      }
      heldStack.push(gesture)
      return getActiveGesture()
    },

    release(key) {
      const gesture = mapKeyToGesture(key)
      if (!gesture) {
        return getActiveGesture()
      }

      const existingIndex = heldStack.indexOf(gesture)
      if (existingIndex !== -1) {
        heldStack.splice(existingIndex, 1)
      }
      return getActiveGesture()
    },

    getActiveGesture,

    clear() {
      heldStack.length = 0
    },
  }
}
