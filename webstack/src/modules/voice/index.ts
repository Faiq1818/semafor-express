export { createBestVoiceRecognizer } from './factory'
export type { CreateBestVoiceRecognizerOptions } from './factory'
export { createNoopVoiceRecognizer } from './noop-voice'
export type {
  VoiceAdapterStatus,
  VoiceListener,
  VoiceReading,
  VoiceRecognizerPort,
} from './port'
export { detectWebSpeechSupport } from './support'
export type {
  SpeechApiVariant,
  SpeechRecognitionAlternativeLike,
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
} from './transcript'
export type { ExtractedVoiceMatch } from './transcript'
export {
  createWebSpeechVoiceRecognizer,
  DEFAULT_WEB_SPEECH_CONFIG,
} from './web-speech'
export type { WebSpeechVoiceConfig } from './web-speech'
