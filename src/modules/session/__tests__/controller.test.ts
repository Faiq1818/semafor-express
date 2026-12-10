import { describe, expect, it, vi } from 'vitest'
import type { GestureIntent, VoiceKeyword } from '../../control'
import { createGestureStabilizer } from '../../pose/domain'
import type { PoseDetectionResult, PoseDetectorPort } from '../../pose/port'
import { createNoopVoiceRecognizer } from '../../voice'
import type { VoiceReading, VoiceRecognizerPort } from '../../voice'
import { createTrainControlSession } from '../controller'
import { toGameCommand, toGameLivePoseInput } from '../game-bridge'

function createFakePoseDetector(
  getGesture: () => GestureIntent | null,
): PoseDetectorPort<string> & { readonly disposed: () => boolean } {
  let isDisposed = false
  return {
    async init() {
      // Ready immediately
    },
    detect() {
      const gesture = getGesture()
      const result: PoseDetectionResult = {
        pose: null,
        evaluation: {
          gesture,
          reason: gesture ? 'gesture_detected' : 'neutral_pose',
          arms: {
            left: 'neutral',
            right: 'neutral',
            angles: { left: 150, right: -68 },
            referenceScale: 0.22,
          },
        },
        inferenceTimeMs: 4.5,
      }
      return result
    },
    dispose() {
      isDisposed = true
    },
    disposed: () => isDisposed,
  }
}

function createStubVoiceRecognizer(
  getKeyword: () => VoiceKeyword | null,
): VoiceRecognizerPort {
  return {
    kind: 'stub',
    available: true,
    unavailableReasonCode: null,
    getSpeechLang: () => 'id-ID',
    setLexicon: vi.fn(),
    setCustomAliases: vi.fn(),
    getStatus: () => 'listening',
    getErrorCode: () => null,
    getOnDeviceStatus: () => 'unsupported',
    isProcessingLocally: () => false,
    checkOnDeviceAvailability: vi.fn(async () => 'unsupported' as const),
    installLocalPack: vi.fn(async () => false),
    init: vi.fn(async () => {}),
    start: vi.fn(async () => {}),
    stop: vi.fn(),
    getLatestReading(): VoiceReading | null {
      const keyword = getKeyword()
      if (!keyword) {
        return null
      }
      return {
        keyword,
        rawTranscript: keyword,
        confidence: 0.99,
        isFinal: true,
        latencyMs: 120,
        timestampMs: 100,
      }
    },
    subscribe: () => () => {},
    subscribeStatus: () => () => {},
    dispose: vi.fn(),
  }
}

describe('createTrainControlSession', () => {
  it('dispatches edge-triggered command in pose_only mode and maps to game contract', async () => {
    let gesture: GestureIntent | null = 'turn_left'
    const detector = createFakePoseDetector(() => gesture)
    const session = createTrainControlSession({
      poseDetector: detector,
      voiceRecognizer: createNoopVoiceRecognizer(),
      stabilizer: createGestureStabilizer({ confirmFrames: 2, clearFrames: 1 }),
      initialValidationMode: 'pose_only',
    })

    await session.init()
    await session.startVoice()

    const frame1 = session.processFrame('f1', 10)
    expect(frame1.snapshot.dispatchedAction).toBeNull()
    expect(toGameLivePoseInput(frame1.snapshot)).toEqual({
      activePose: 'LEFT',
      holdProgress: 0.5,
      angles: { left: 150, right: -68 },
    })

    // Frame 2 commits gesture and dispatches once
    const frame2 = session.processFrame('f2', 20)
    expect(frame2.snapshot.dispatchedAction).toBe('move_left')
    expect(toGameCommand(frame2.snapshot.dispatchedAction!)).toBe('LEFT')

    // Holding the same gesture does not re-dispatch on frame 3
    const frame3 = session.processFrame('f3', 30)
    expect(frame3.snapshot.dispatchedAction).toBeNull()

    // Returning to neutral resets edge trigger
    gesture = null
    const frame4 = session.processFrame('f4', 40)
    expect(toGameLivePoseInput(frame4.snapshot).activePose).toBe('NEUTRAL')

    session.dispose()
    expect(detector.disposed()).toBe(true)
  })

  it('enforces Rule 5 in strict mode with no-op and stub voice adapters', async () => {
    let voiceKeyword: VoiceKeyword | null = null
    const voice = createStubVoiceRecognizer(() => voiceKeyword)
    const session = createTrainControlSession({
      poseDetector: createFakePoseDetector(() => 'stop'),
      voiceRecognizer: voice,
      stabilizer: createGestureStabilizer({ confirmFrames: 1, clearFrames: 1 }),
      initialValidationMode: 'strict',
    })

    await session.init()

    const missingVoice = session.processFrame('f1', 10)
    expect(missingVoice.snapshot.decision).toMatchObject({
      status: 'ignored',
      reason: 'missing_voice',
      action: 'none',
    })
    expect(missingVoice.snapshot.dispatchedAction).toBeNull()

    voiceKeyword = 'jalan'
    const mismatched = session.processFrame('f2', 20)
    expect(mismatched.snapshot.decision).toMatchObject({
      status: 'ignored',
      reason: 'mismatch',
      action: 'none',
    })

    voiceKeyword = 'stop'
    const matched = session.processFrame('f3', 30)
    expect(matched.snapshot.decision).toMatchObject({
      status: 'accepted',
      reason: 'matched',
      action: 'stop_train',
    })
    expect(matched.snapshot.dispatchedAction).toBe('stop_train')
    expect(toGameCommand(matched.snapshot.dispatchedAction!)).toBe('STOP')

    session.dispose()
    expect(voice.dispose).toHaveBeenCalledTimes(1)
  })

  it('validates keyboard-hold external gesture with voice without running poseDetector', async () => {
    let voiceKeyword: VoiceKeyword | null = null
    const detectSpy = vi.fn(() => {
      throw new Error(
        'poseDetector.detect should not be called in keyboard mode',
      )
    })
    const voice = createStubVoiceRecognizer(() => voiceKeyword)
    const session = createTrainControlSession({
      poseDetector: {
        init: vi.fn(async () => {}),
        detect: detectSpy,
        dispose: vi.fn(),
      },
      voiceRecognizer: voice,
      initialValidationMode: 'strict',
    })

    await session.initVoice()
    await session.startVoice()

    // Hold A without voice -> ignored (missing_voice)
    const waiting = session.processExternalGesture('turn_left', 100)
    expect(waiting.decision).toMatchObject({
      status: 'ignored',
      reason: 'missing_voice',
    })
    expect(waiting.dispatchedAction).toBeNull()

    // Speak wrong word while holding A -> ignored (mismatch)
    voiceKeyword = 'kanan'
    const mismatch = session.processExternalGesture('turn_left', 150)
    expect(mismatch.decision).toMatchObject({
      status: 'ignored',
      reason: 'mismatch',
    })
    expect(mismatch.dispatchedAction).toBeNull()

    // Speak matching word while holding A -> accepted + dispatched once
    voiceKeyword = 'kiri'
    const matched = session.processExternalGesture('turn_left', 200)
    expect(matched.decision).toMatchObject({
      status: 'accepted',
      reason: 'matched',
      action: 'move_left',
    })
    expect(matched.dispatchedAction).toBe('move_left')

    // Continuing to hold does not re-dispatch
    const stillHeld = session.processExternalGesture('turn_left', 250)
    expect(stillHeld.dispatchedAction).toBeNull()

    expect(detectSpy).not.toHaveBeenCalled()
    session.dispose()
  })
})
