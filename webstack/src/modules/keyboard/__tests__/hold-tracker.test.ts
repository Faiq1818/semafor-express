import { describe, expect, it } from 'vitest'
import { createKeyboardHoldTracker, mapKeyToGesture } from '../index'

describe('mapKeyToGesture', () => {
  it('maps WASD and arrow keys case-insensitively', () => {
    expect(mapKeyToGesture('a')).toBe('turn_left')
    expect(mapKeyToGesture('ArrowLeft')).toBe('turn_left')
    expect(mapKeyToGesture('D')).toBe('turn_right')
    expect(mapKeyToGesture('ArrowRight')).toBe('turn_right')
    expect(mapKeyToGesture('s')).toBe('stop')
    expect(mapKeyToGesture('ArrowDown')).toBe('stop')
    expect(mapKeyToGesture('W')).toBe('start')
    expect(mapKeyToGesture('ArrowUp')).toBe('start')
    expect(mapKeyToGesture('r')).toBeNull()
  })
})

describe('createKeyboardHoldTracker', () => {
  it('tracks overlapping held keys and falls back cleanly on release', () => {
    const tracker = createKeyboardHoldTracker()

    expect(tracker.getActiveGesture()).toBeNull()
    expect(tracker.press('a')).toBe('turn_left')
    expect(tracker.press('d')).toBe('turn_right')

    // Releasing A while D is still held keeps D active
    expect(tracker.release('a')).toBe('turn_right')
    // Releasing D clears active gesture
    expect(tracker.release('d')).toBeNull()

    // Press two keys and clear on window blur
    tracker.press('w')
    tracker.press('s')
    expect(tracker.getActiveGesture()).toBe('stop')
    tracker.clear()
    expect(tracker.getActiveGesture()).toBeNull()
  })
})
