export const MIN_PREVIEW_DURATION_SECONDS = 8;
export const MAX_PREVIEW_DURATION_SECONDS = 30;
export const MAX_AUDIO_SOURCE_BYTES = 50 * 1024 * 1024;

export const SUPPORTED_AUDIO_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/ogg",
]);

export const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "m4a",
  "aac",
  "ogg",
]);
