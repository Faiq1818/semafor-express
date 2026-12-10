import type { TranslationCatalog, VoiceLexicon } from '../types'

export const EN_VOICE_LEXICON: VoiceLexicon = {
  locale: 'en',
  speechLang: 'en-US',
  displayKeywords: {
    kanan: 'right',
    kiri: 'left',
    stop: 'stop',
    jalan: 'go',
  },
  canonicalWords: [
    { word: 'right', keyword: 'kanan' },
    { word: 'left', keyword: 'kiri' },
    { word: 'stop', keyword: 'stop' },
    { word: 'go', keyword: 'jalan' },
  ],
  aliases: {
    right: 'kanan',
    write: 'kanan',
    wright: 'kanan',
    ride: 'kanan',
    bright: 'kanan',
    left: 'kiri',
    lift: 'kiri',
    let: 'kiri',
    kept: 'kiri',
    stop: 'stop',
    top: 'stop',
    stock: 'stop',
    stomp: 'stop',
    halt: 'stop',
    hold: 'stop',
    go: 'jalan',
    start: 'jalan',
    move: 'jalan',
    walk: 'jalan',
    run: 'jalan',
    forward: 'jalan',
  },
}

export const EN_MESSAGES: TranslationCatalog = {
  locale: 'en',
  localeCodeLabel: 'EN',
  appTitle: 'Semafor Express',
  aria: {
    railwayArena: '2D Railway Arena',
    lives: 'Lives',
  },
  hud: {
    score: 'SCORE',
    combo: 'COMBO',
    wave: 'WAVE',
    semaphorePanelTitle: 'Semaphore & Targets',
    modePoseBadge: 'Pose Mode',
    modeHoldVoiceBadge: 'Hold + Voice',
    restartButton: 'Restart [R]',
  },
  modal: {
    gameOverTitle: 'Shift Complete!',
    gameOverSummary: ({ score, wave, clearedCount, maxCombo }) =>
      `Score: ${score} · Wave ${wave} · ${clearedCount} trains cleared · Max Combo x${maxCombo}.`,
    introBody:
      'Route Blue Trains Left [A] and Amber Trains Right [D]. Hold them with STOP [S] when a red crossing train passes, then GO [W]. Choose Keyboard / Pose and Voice in the bottom-right panel.',
    playAgainButton: 'Play Again',
    startPlayingButton: 'Start Playing',
  },
  commands: {
    turn_left: {
      label: 'Turn Left',
      shortTitle: 'LEFT -> Blue Station',
      gestureHint: 'Raise left arm · [A]',
    },
    turn_right: {
      label: 'Turn Right',
      shortTitle: 'RIGHT -> Amber Station',
      gestureHint: 'Raise right arm · [D]',
    },
    stop: {
      label: 'Stop',
      shortTitle: 'STOP',
      gestureHint: 'Lower both arms · [S]',
    },
    start: {
      label: 'Go',
      shortTitle: 'GO',
      gestureHint: 'Raise both arms · [W]',
    },
  },
  dock: {
    title: 'Input Control',
    openButton: 'Open',
    closeButton: 'Hide',
    cameraPausedHint:
      'Camera paused. Click Activate Camera to resume pose tracking.',
    gestureSourceLabel: 'Gesture Source (pick one):',
    keyboardOption: 'Keyboard',
    poseOption: 'Pose Camera',
    loadingShort: 'Loading...',
    loadingModel: 'Loading Model...',
    voiceToggleOn: 'Voice (Web Speech): ON',
    voiceToggleOff: 'Voice (Web Speech): OFF',
    voiceToggleUnavailable: 'Voice: Unavailable (No-Op)',
    micLabel: 'Mic',
    leftArmLabel: 'Left',
    rightArmLabel: 'Right',
    keyboardVoiceHint:
      'Voice simulation active: hold [A/D/S/W] then say left, right, stop, or go.',
    pauseCameraButton: 'Pause Camera',
    activateCameraButton: 'Activate Camera',
    comboPoseVoice: 'Pose + Voice',
    comboPoseOnly: 'Pose Only',
    comboKeyboardVoice: 'Keyboard (Hold) + Voice',
    comboKeyboardOnly: 'Keyboard Only',
    statusCameraIdle: 'Camera idle',
    statusLoadingMediaPipe: 'Loading MediaPipe...',
    statusCameraFailed: 'Camera failed',
    statusMismatch: (commandLabel) => `${commandLabel} (voice mismatch)`,
    statusSpeakPrompt: (commandLabel, spokenWord) =>
      `${commandLabel} (say "${spokenWord}")`,
    statusKeyboardVoiceReady: 'Hold [A/D/S/W] + speak',
    statusKeyboardReady: 'Ready for [A/D/S/W]',
    statusNoPose: 'Body not visible',
    statusNeutralPose: 'Neutral pose',
    voiceUnavailableBadge: 'Voice: unavailable (no-op)',
    voiceOffBadge: 'Voice: off',
    voiceErrorBadge: 'Voice: error',
    voiceMatchedBadge: (spokenWord, latencyMs) => {
      const latency = latencyMs !== null ? ` (${latencyMs}ms)` : ''
      return `Voice: "${spokenWord.toUpperCase()}"${latency}`
    },
    voiceHeardBadge: (transcript) => `Heard: "${transcript}"`,
    voiceListeningBadge: (speechLang) => `Voice: listening (${speechLang})`,
    voiceReadyBadge: 'Voice: ready',
    voiceLocalBadge: 'Local',
    voiceInstallLocalButton: (speechLang) =>
      `Download Local Model (${speechLang})`,
    voiceInstallingLocalButton: 'Downloading Local Model...',
    browserVersionOutdated: ({ browserName, version, minVersion }) =>
      `${browserName} ${version} is below minimum supported version (${minVersion}+).`,
    browserMobileUnsupported: (browserName) =>
      `${browserName} on Android does not support Web Speech API yet.`,
  },
  arms: {
    raised: 'UP',
    lowered: 'DOWN',
    neutral: 'NEUTRAL',
    undetected: '-',
  },
  errors: {
    voiceUnavailable: {
      no_window: 'Browser environment is unavailable.',
      insecure_context: 'Web Speech API requires HTTPS or localhost.',
      unsupported_browser: 'This browser does not support Web Speech API.',
      fallback_noop: 'Voice recognition is unavailable (no-op fallback).',
    },
    voice: {
      not_allowed: 'Microphone permission was denied by the browser.',
      service_not_allowed: 'Web Speech API service was blocked by the browser.',
      audio_capture: 'Microphone not found or busy in another application.',
      network: 'Network error communicating with Web Speech API.',
      unknown: 'An unexpected Web Speech API error occurred.',
    },
    session: {
      camera_unsupported:
        'Camera is unavailable in this browser (navigator.mediaDevices unsupported).',
      camera_or_mediapipe_failed: 'Failed to start camera or MediaPipe.',
      pose_init_failed: 'Failed to initialize MediaPipe Pose model.',
      session_init_failed: 'Failed to initialize pose or voice modules.',
    },
  },
  calibration: {
    startButton: 'Calibrate Voice',
    resetButton: 'Reset',
    skipButton: 'Skip',
    cancelButton: 'Cancel',
    doneButton: 'Done',
    noisePrompt: 'Stay quiet (~1s) to measure room noise floor...',
    wordPrompt: (step, total, word) =>
      `Calibrating ${step}/${total} — Say "${word.toUpperCase()}"`,
    savedSummary: (aliasCount) =>
      `Calibration saved (${aliasCount} active aliases).`,
    activeProfileBadge: (aliasCount) => `Calibrated (${aliasCount} aliases)`,
    micHealth: {
      ok: 'Mic: Normal',
      too_quiet: 'Mic: Too quiet (move closer)',
      too_noisy: 'Mic: Noisy environment',
    },
  },
  game: {
    stationLeft: 'BLUE STATION',
    stationRight: 'AMBER STATION',
    signalStop: 'STOP',
    signalGo: 'GO',
    commandBadges: {
      LEFT: '< LEFT',
      RIGHT: 'RIGHT >',
      STOP: 'STOP!',
      GO: 'GO!',
    },
    telegraphBlue: '< BLUE',
    telegraphAmber: 'AMBER >',
    telegraphCrossLeft: '< CROSS',
    telegraphCrossRight: 'CROSS >',
    telegraphExpressLeft: 'FAST <',
    telegraphExpressRight: 'FAST >',
    popupWrongStation: 'WRONG STATION!',
    popupCrash: 'CRASH! -1',
    popupCloseCall: 'CLOSE CALL! +250',
    popupWavePrefix: 'WAVE',
  },
}
