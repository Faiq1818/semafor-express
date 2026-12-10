import { COMMAND_RULE_BY_GESTURE } from './rules'
import type {
  CommandDecision,
  CommandValidationInput,
  ValidationMode,
} from './types'

/**
 * Rule 5 validator.
 * - `strict` (default): accepts only when BOTH gesture and voice are present and match.
 * - `pose_only`: temporary mode while the voice path is no-op, accepting any detected gesture.
 */
export function validateCommand(
  input: CommandValidationInput,
  mode: ValidationMode = 'strict',
): CommandDecision {
  const { gesture, voice } = input

  if (mode === 'pose_only') {
    if (gesture === null) {
      return {
        status: 'ignored',
        reason: 'missing_gesture',
        gesture: null,
        voice,
        action: 'none',
        rule: null,
      }
    }

    const rule = COMMAND_RULE_BY_GESTURE[gesture]
    return {
      status: 'accepted',
      reason: 'pose_only_accepted',
      gesture,
      voice,
      action: rule.action,
      rule,
    }
  }

  if (gesture === null && voice === null) {
    return {
      status: 'ignored',
      reason: 'missing_both',
      gesture: null,
      voice: null,
      action: 'none',
      rule: null,
    }
  }

  if (gesture === null) {
    return {
      status: 'ignored',
      reason: 'missing_gesture',
      gesture: null,
      voice,
      action: 'none',
      rule: null,
    }
  }

  if (voice === null) {
    return {
      status: 'ignored',
      reason: 'missing_voice',
      gesture,
      voice: null,
      action: 'none',
      rule: null,
    }
  }

  const rule = COMMAND_RULE_BY_GESTURE[gesture]
  if (rule.expectedVoice !== voice) {
    return {
      status: 'ignored',
      reason: 'mismatch',
      gesture,
      voice,
      action: 'none',
      rule: null,
    }
  }

  return {
    status: 'accepted',
    reason: 'matched',
    gesture,
    voice,
    action: rule.action,
    rule,
  }
}
