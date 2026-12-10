import type { TranslationCatalog, VoiceLexicon } from '../types'

export const ID_VOICE_LEXICON: VoiceLexicon = {
  locale: 'id',
  speechLang: 'id-ID',
  displayKeywords: {
    kanan: 'kanan',
    kiri: 'kiri',
    stop: 'stop',
    jalan: 'jalan',
  },
  canonicalWords: [
    { word: 'kanan', keyword: 'kanan' },
    { word: 'kiri', keyword: 'kiri' },
    { word: 'stop', keyword: 'stop' },
    { word: 'jalan', keyword: 'jalan' },
  ],
  aliases: {
    kanan: 'kanan',
    kanannya: 'kanan',
    kahanan: 'kanan',
    tanan: 'kanan',
    kalan: 'kanan',
    ganan: 'kanan',
    kiri: 'kiri',
    kirinya: 'kiri',
    kirim: 'kiri',
    giri: 'kiri',
    ciri: 'kiri',
    diri: 'kiri',
    stop: 'stop',
    setop: 'stop',
    stok: 'stop',
    staf: 'stop',
    stob: 'stop',
    stap: 'stop',
    top: 'stop',
    berhenti: 'stop',
    henti: 'stop',
    jalan: 'jalan',
    berjalan: 'jalan',
    jalani: 'jalan',
    jalam: 'jalan',
    maju: 'jalan',
  },
}

export const ID_MESSAGES: TranslationCatalog = {
  locale: 'id',
  localeCodeLabel: 'ID',
  appTitle: 'Semafor Express',
  aria: {
    railwayArena: 'Arena Rel Kereta 2D',
    lives: 'Nyawa',
  },
  hud: {
    score: 'SKOR',
    combo: 'COMBO',
    wave: 'WAVE',
    semaphorePanelTitle: 'Semafor & Tujuan',
    modePoseBadge: 'Mode Pose',
    modeHoldVoiceBadge: 'Hold + Suara',
    restartButton: 'Ulang [R]',
  },
  modal: {
    gameOverTitle: 'Shift Selesai!',
    gameOverSummary: ({ score, wave, clearedCount, maxCombo }) =>
      `Skor: ${score} · Wave ${wave} · ${clearedCount} kereta selamat · Max Combo x${maxCombo}.`,
    introBody:
      'Arahkan Kereta Biru ke Kiri [A] dan Kereta Kuning ke Kanan [D]. Tahan dengan STOP [S] saat kereta merah melintas, lalu JALAN [W]. Pilih kombinasi Keyboard / Pose dan Suara di pojok kanan bawah.',
    playAgainButton: 'Main Lagi',
    startPlayingButton: 'Mulai Bermain',
  },
  commands: {
    turn_left: {
      label: 'Belok Kiri',
      shortTitle: 'KIRI -> Stasiun Biru',
      gestureHint: 'Angkat tangan kiri · [A]',
    },
    turn_right: {
      label: 'Belok Kanan',
      shortTitle: 'KANAN -> Stasiun Kuning',
      gestureHint: 'Angkat tangan kanan · [D]',
    },
    stop: {
      label: 'Berhenti',
      shortTitle: 'STOP',
      gestureHint: 'Turunkan kedua tangan · [S]',
    },
    start: {
      label: 'Mulai Berjalan',
      shortTitle: 'JALAN',
      gestureHint: 'Angkat kedua tangan · [W]',
    },
  },
  dock: {
    title: 'Kontrol Input',
    openButton: 'Buka',
    closeButton: 'Tutup',
    cameraPausedHint:
      'Kamera dijeda. Klik Aktifkan Kamera untuk melanjutkan deteksi pose.',
    gestureSourceLabel: 'Sumber Gestur (pilih satu):',
    keyboardOption: 'Keyboard',
    poseOption: 'Pose Kamera',
    loadingShort: 'Memuat...',
    loadingModel: 'Memuat Model...',
    voiceToggleOn: 'Suara (Web Speech): AKTIF',
    voiceToggleOff: 'Suara (Web Speech): NONAKTIF',
    voiceToggleUnavailable: 'Suara: Tidak Tersedia (No-Op)',
    micLabel: 'Mic',
    leftArmLabel: 'Kiri',
    rightArmLabel: 'Kanan',
    keyboardVoiceHint:
      'Simulasi suara aktif: tahan [A/D/S/W] lalu ucapkan kiri, kanan, stop, atau jalan.',
    pauseCameraButton: 'Jeda Kamera',
    activateCameraButton: 'Aktifkan Kamera',
    comboPoseVoice: 'Pose + Suara',
    comboPoseOnly: 'Pose Saja',
    comboKeyboardVoice: 'Keyboard (Hold) + Suara',
    comboKeyboardOnly: 'Keyboard Saja',
    statusCameraIdle: 'Kamera nonaktif',
    statusLoadingMediaPipe: 'Memuat MediaPipe...',
    statusCameraFailed: 'Kamera gagal',
    statusMismatch: (commandLabel) => `${commandLabel} (suara tidak cocok)`,
    statusSpeakPrompt: (commandLabel, spokenWord) =>
      `${commandLabel} (ucap "${spokenWord}")`,
    statusKeyboardVoiceReady: 'Tahan [A/D/S/W] + ucapkan',
    statusKeyboardReady: 'Siap menerima [A/D/S/W]',
    statusNoPose: 'Tubuh belum terlihat',
    statusNeutralPose: 'Posisi netral',
    voiceUnavailableBadge: 'Suara: tidak tersedia (no-op)',
    voiceOffBadge: 'Suara: nonaktif',
    voiceErrorBadge: 'Suara: error',
    voiceMatchedBadge: (spokenWord, latencyMs) => {
      const latency = latencyMs !== null ? ` (${latencyMs}ms)` : ''
      return `Suara: "${spokenWord.toUpperCase()}"${latency}`
    },
    voiceHeardBadge: (transcript) => `Terdengar: "${transcript}"`,
    voiceListeningBadge: (speechLang) => `Suara: mendengarkan (${speechLang})`,
    voiceReadyBadge: 'Suara: siap',
    voiceLocalBadge: 'Lokal',
    voiceInstallLocalButton: (speechLang) =>
      `Unduh Model Lokal (${speechLang})`,
    voiceInstallingLocalButton: 'Mengunduh Model Lokal...',
    browserVersionOutdated: ({ browserName, version, minVersion }) =>
      `${browserName} ${version} di bawah versi minimum (${minVersion}+).`,
    browserMobileUnsupported: (browserName) =>
      `${browserName} Android belum mendukung Web Speech API.`,
  },
  arms: {
    raised: 'NAIK',
    lowered: 'TURUN',
    neutral: 'NETRAL',
    undetected: '-',
  },
  errors: {
    voiceUnavailable: {
      no_window: 'Lingkungan browser tidak tersedia.',
      insecure_context: 'Web Speech API membutuhkan HTTPS atau localhost.',
      unsupported_browser: 'Browser ini tidak mendukung Web Speech API.',
      fallback_noop: 'Pengenalan suara tidak tersedia (fallback no-op).',
    },
    voice: {
      not_allowed: 'Izin mikrofon ditolak oleh browser.',
      service_not_allowed: 'Layanan Web Speech API diblokir oleh browser.',
      audio_capture:
        'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.',
      network: 'Gangguan koneksi ke layanan Web Speech API.',
      unknown: 'Terjadi kesalahan pada Web Speech API.',
    },
    session: {
      camera_unsupported:
        'Kamera tidak tersedia pada browser ini (navigator.mediaDevices tidak didukung).',
      camera_or_mediapipe_failed: 'Gagal memulai kamera atau MediaPipe.',
      pose_init_failed: 'Gagal menginisialisasi model MediaPipe Pose.',
      session_init_failed: 'Gagal menginisialisasi modul pose atau suara.',
    },
  },
  calibration: {
    startButton: 'Kalibrasi Suara',
    resetButton: 'Reset',
    skipButton: 'Lewati',
    cancelButton: 'Batal',
    doneButton: 'Selesai',
    noisePrompt: 'Diam sebentar (~1 dtk) untuk ukur kebisingan ruangan...',
    wordPrompt: (step, total, word) =>
      `Kalibrasi ${step}/${total} — Ucapkan "${word.toUpperCase()}"`,
    savedSummary: (aliasCount) =>
      `Kalibrasi tersimpan (${aliasCount} alias aktif).`,
    activeProfileBadge: (aliasCount) => `Terkalibrasi (${aliasCount} alias)`,
    micHealth: {
      ok: 'Mic: Normal',
      too_quiet: 'Mic: Terlalu pelan (dekatkan mic)',
      too_noisy: 'Mic: Ruangan cukup bising',
    },
  },
  game: {
    stationLeft: 'STASIUN BIRU',
    stationRight: 'STASIUN KUNING',
    signalStop: 'STOP',
    signalGo: 'JALAN',
    commandBadges: {
      LEFT: '< KIRI',
      RIGHT: 'KANAN >',
      STOP: 'STOP!',
      GO: 'JALAN!',
    },
    telegraphBlue: '< BIRU',
    telegraphAmber: 'KUNING >',
    telegraphCrossLeft: '< LINTAS',
    telegraphCrossRight: 'LINTAS >',
    telegraphExpressLeft: 'FAST <',
    telegraphExpressRight: 'FAST >',
    popupWrongStation: 'SALAH STASIUN!',
    popupCrash: 'TABRAKAN! -1',
    popupCloseCall: 'CLOSE CALL! +250',
    popupWavePrefix: 'WAVE',
  },
}
