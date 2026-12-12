// Публичный API звука. Клипы — по id: файлы public/audio/<id>.mp3 (этап 2) или синтезированные
// (dtmf:0…9, fx:wrong, fx:chime, loop:ringback, loop:ringtone — см. synth.ts).
export {
  AudioEngine,
  type AudioEngineDeps,
  type Channel,
  type PlayOptions,
  type PlayResult,
  type SequenceItem,
  type SequenceOptions,
} from './AudioEngine';
export { getAudioEngine, installAudioUnlock } from './engine';
export { AudioProvider } from './AudioProvider';
export { useAudio } from './useAudio';
export { RINGBACK, SYNTH_CLIPS } from './synth';
