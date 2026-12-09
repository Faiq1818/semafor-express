export type GestureIntent = 'turn_right' | 'turn_left' | 'stop' | 'start'

export type GestureSource = 'keyboard' | 'pose'

export type VoiceKeyword = 'kanan' | 'kiri' | 'stop' | 'jalan'

export type TrainAction =
  'move_right' | 'move_left' | 'stop_train' | 'start_train' | 'none'

export type ExecutableTrainAction = Exclude<TrainAction, 'none'>

/**
 * - `strict`: Enforces Rule 5 (both gesture and voice must be detected and match).
 * - `pose_only`: Temporary testing mode while voice backend is no-op, allowing
 *   stabilized poses to drive the game directly.
 */
export type ValidationMode = 'strict' | 'pose_only'

export interface CommandRule {
  readonly gesture: GestureIntent
  readonly expectedVoice: VoiceKeyword
  readonly action: ExecutableTrainAction
  readonly label: string
  readonly gestureDescription: string
  readonly actionDescription: string
}

export interface CommandValidationInput {
  readonly gesture: GestureIntent | null
  readonly voice: VoiceKeyword | null
}

export type AcceptedValidationReason = 'matched' | 'pose_only_accepted'

export type IgnoredValidationReason =
  'missing_both' | 'missing_gesture' | 'missing_voice' | 'mismatch'

export type ValidationReason =
  AcceptedValidationReason | IgnoredValidationReason

export type CommandDecision =
  | {
      readonly status: 'accepted'
      readonly reason: AcceptedValidationReason
      readonly gesture: GestureIntent
      readonly voice: VoiceKeyword | null
      readonly action: ExecutableTrainAction
      readonly rule: CommandRule
    }
  | {
      readonly status: 'ignored'
      readonly reason: IgnoredValidationReason
      readonly gesture: GestureIntent | null
      readonly voice: VoiceKeyword | null
      readonly action: 'none'
      readonly rule: null
    }
