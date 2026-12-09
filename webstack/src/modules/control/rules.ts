import type { CommandRule, GestureIntent, VoiceKeyword } from './types'

/**
 * Canonical command rules aligned with the current signalman sprites:
 * - LEFT  (kiriturunkanannaik.png)         -> left arm raised
 * - RIGHT (kiriturunkanannaik.png flipped) -> right arm raised
 * - STOP  (kiriturunkananturun.png)        -> both arms lowered
 * - GO    (kirinaikkanannaik.png)          -> both arms raised
 */
export const COMMAND_RULES: readonly CommandRule[] = [
  {
    gesture: 'turn_left',
    expectedVoice: 'kiri',
    action: 'move_left',
    label: 'Belok Kiri',
    gestureDescription: 'Angkat tangan kiri',
    actionDescription: 'Kereta berpindah ke jalur kiri',
  },
  {
    gesture: 'turn_right',
    expectedVoice: 'kanan',
    action: 'move_right',
    label: 'Belok Kanan',
    gestureDescription: 'Angkat tangan kanan',
    actionDescription: 'Kereta berpindah ke jalur kanan',
  },
  {
    gesture: 'stop',
    expectedVoice: 'stop',
    action: 'stop_train',
    label: 'Berhenti',
    gestureDescription: 'Turunkan kedua tangan',
    actionDescription: 'Kereta berhenti',
  },
  {
    gesture: 'start',
    expectedVoice: 'jalan',
    action: 'start_train',
    label: 'Mulai Berjalan',
    gestureDescription: 'Angkat kedua tangan',
    actionDescription: 'Kereta mulai bergerak',
  },
] as const

export const COMMAND_RULE_BY_GESTURE: Readonly<
  Record<GestureIntent, CommandRule>
> = {
  turn_left: COMMAND_RULES[0],
  turn_right: COMMAND_RULES[1],
  stop: COMMAND_RULES[2],
  start: COMMAND_RULES[3],
}

const VALID_VOICE_KEYWORDS: ReadonlySet<VoiceKeyword> = new Set([
  'kanan',
  'kiri',
  'stop',
  'jalan',
])

export function normalizeVoiceKeyword(
  raw: string | null | undefined,
): VoiceKeyword | null {
  if (!raw) {
    return null
  }

  const normalized = raw.trim().toLowerCase()
  if (VALID_VOICE_KEYWORDS.has(normalized as VoiceKeyword)) {
    return normalized as VoiceKeyword
  }

  return null
}
