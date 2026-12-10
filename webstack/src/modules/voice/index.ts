export {
  CALIBRATION_KEYWORDS,
  clearCalibrationProfile,
  computeAverageNoiseFloor,
  evaluateMicHealth,
  extractCalibrationToken,
  loadCalibrationProfile,
  saveCalibrationProfile,
} from './calibration'
export type { MicHealthStatus, VoiceCalibrationProfile } from './calibration'
export { createBestVoiceRecognizer } from './factory'
export type { CreateBestVoiceRecognizerOptions } from './factory'
export { createMicLevelMeter } from './mic-meter'
export type { MicLevelListener, MicLevelMeter } from './mic-meter'
export { createNoopVoiceRecognizer } from './noop-voice'
export type {
  OnDeviceSpeechStatus,
  VoiceAdapterStatus,
  VoiceListener,
  VoiceReading,
  VoiceRecognizerPort,
  VoiceStatusListener,
} from './port'
export {
  checkOnDeviceSpeechSupport,
  detectBrowserVersion,
  detectWebSpeechSupport,
  installOnDeviceSpeechPack,
  MIN_SPEECH_BROWSER_VERSIONS,
} from './support'
export type {
  BrowserFamily,
  BrowserVersionInfo,
  SpeechApiVariant,
  SpeechRecognitionAlternativeLike,
  SpeechRecognitionAvailabilityOptions,
  SpeechRecognitionConstructor,
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionEventLike,
  SpeechRecognitionInstance,
  SpeechRecognitionResultLike,
  SpeechRecognitionResultListLike,
  SpeechSupportEnvironment,
  VoiceSupportReport,
} from './support'
export {
  extractKeywordFromTranscript,
  extractMatchFromSpeechResult,
  levenshteinDistance,
} from './transcript'
export type { ExtractedVoiceMatch } from './transcript'
export {
  createWebSpeechVoiceRecognizer,
  DEFAULT_WEB_SPEECH_CONFIG,
} from './web-speech'
export type { WebSpeechVoiceConfig } from './web-speech'
