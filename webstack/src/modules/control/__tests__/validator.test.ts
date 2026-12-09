import { describe, expect, it } from 'vitest'
import { normalizeVoiceKeyword, validateCommand } from '../index'

describe('normalizeVoiceKeyword', () => {
  it('normalizes valid keywords regardless of casing or whitespace', () => {
    expect(normalizeVoiceKeyword('  Kanan ')).toBe('kanan')
    expect(normalizeVoiceKeyword('KIRI')).toBe('kiri')
    expect(normalizeVoiceKeyword('stop')).toBe('stop')
    expect(normalizeVoiceKeyword('Jalan')).toBe('jalan')
  })

  it('returns null for unrecognized or empty input', () => {
    expect(normalizeVoiceKeyword('')).toBeNull()
    expect(normalizeVoiceKeyword('   ')).toBeNull()
    expect(normalizeVoiceKeyword(null)).toBeNull()
    expect(normalizeVoiceKeyword('mundur')).toBeNull()
  })
})

describe('validateCommand in strict mode (Rule 5)', () => {
  it('accepts all four matching gesture + voice pairs', () => {
    expect(
      validateCommand({ gesture: 'turn_right', voice: 'kanan' }),
    ).toMatchObject({
      status: 'accepted',
      reason: 'matched',
      action: 'move_right',
    })

    expect(
      validateCommand({ gesture: 'turn_left', voice: 'kiri' }),
    ).toMatchObject({
      status: 'accepted',
      reason: 'matched',
      action: 'move_left',
    })

    expect(validateCommand({ gesture: 'stop', voice: 'stop' })).toMatchObject({
      status: 'accepted',
      reason: 'matched',
      action: 'stop_train',
    })

    expect(validateCommand({ gesture: 'start', voice: 'jalan' })).toMatchObject(
      {
        status: 'accepted',
        reason: 'matched',
        action: 'start_train',
      },
    )
  })

  it('ignores command when voice is missing', () => {
    expect(
      validateCommand({ gesture: 'turn_right', voice: null }),
    ).toMatchObject({
      status: 'ignored',
      reason: 'missing_voice',
      action: 'none',
    })
  })

  it('ignores command when gesture is missing', () => {
    expect(validateCommand({ gesture: null, voice: 'stop' })).toMatchObject({
      status: 'ignored',
      reason: 'missing_gesture',
      action: 'none',
    })
  })

  it('ignores command when both gesture and voice are missing', () => {
    expect(validateCommand({ gesture: null, voice: null })).toMatchObject({
      status: 'ignored',
      reason: 'missing_both',
      action: 'none',
    })
  })

  it('ignores command when gesture and voice do not match', () => {
    expect(
      validateCommand({ gesture: 'turn_right', voice: 'kiri' }),
    ).toMatchObject({
      status: 'ignored',
      reason: 'mismatch',
      action: 'none',
    })

    expect(validateCommand({ gesture: 'stop', voice: 'jalan' })).toMatchObject({
      status: 'ignored',
      reason: 'mismatch',
      action: 'none',
    })
  })
})

describe('validateCommand in pose_only mode', () => {
  it('accepts a detected gesture even when voice is null', () => {
    expect(
      validateCommand({ gesture: 'start', voice: null }, 'pose_only'),
    ).toMatchObject({
      status: 'accepted',
      reason: 'pose_only_accepted',
      action: 'start_train',
    })
  })

  it('ignores when gesture is null', () => {
    expect(
      validateCommand({ gesture: null, voice: null }, 'pose_only'),
    ).toMatchObject({
      status: 'ignored',
      reason: 'missing_gesture',
      action: 'none',
    })
  })
})
