import {
  MAX_AUDIO_SOURCE_BYTES,
  MAX_PREVIEW_DURATION_SECONDS,
  MIN_PREVIEW_DURATION_SECONDS,
  SUPPORTED_AUDIO_EXTENSIONS,
  SUPPORTED_AUDIO_MIME_TYPES,
} from "./audioPreview.constants";
import type { PreviewSelection } from "./audioPreview.types";

const roundTime = (value: number) => Math.round(value * 10) / 10;

export function formatAudioTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const minutes = Math.floor(safe / 60);
  const remaining = safe - minutes * 60;
  return `${minutes}:${remaining.toFixed(1).padStart(4, "0")}`;
}

export function validateAudioFile(file: Pick<File, "name" | "size" | "type">): string | null {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!SUPPORTED_AUDIO_MIME_TYPES.has(file.type.toLowerCase()) ||
      !SUPPORTED_AUDIO_EXTENSIONS.has(extension)) {
    return "Your browser could not read this audio format. Try MP3, WAV, M4A, AAC, or OGG.";
  }
  if (file.size > MAX_AUDIO_SOURCE_BYTES) {
    return "Audio files must be 50 MB or smaller for browser-based preview editing.";
  }
  return null;
}

export function getDefaultPreviewSelection(duration: number): PreviewSelection {
  if (!Number.isFinite(duration) || duration < MIN_PREVIEW_DURATION_SECONDS) {
    return { start: 0, end: Math.max(0, roundTime(duration)) };
  }
  return { start: 0, end: roundTime(Math.min(duration, MAX_PREVIEW_DURATION_SECONDS)) };
}

export function clampSelection(
  selection: PreviewSelection,
  duration: number,
  moving: "start" | "end" | "region",
  regionDelta = 0,
): PreviewSelection {
  const trackDuration = Math.max(0, duration);
  if (moving === "region") {
    const width = Math.min(
      MAX_PREVIEW_DURATION_SECONDS,
      Math.max(MIN_PREVIEW_DURATION_SECONDS, selection.end - selection.start),
    );
    const start = Math.min(Math.max(0, selection.start + regionDelta), Math.max(0, trackDuration - width));
    return { start: roundTime(start), end: roundTime(Math.min(trackDuration, start + width)) };
  }

  if (moving === "start") {
    const minimum = Math.max(0, selection.end - MAX_PREVIEW_DURATION_SECONDS);
    const maximum = Math.max(minimum, selection.end - MIN_PREVIEW_DURATION_SECONDS);
    return {
      start: roundTime(Math.min(Math.max(selection.start, minimum), maximum)),
      end: roundTime(Math.min(trackDuration, selection.end)),
    };
  }

  const minimum = Math.min(trackDuration, selection.start + MIN_PREVIEW_DURATION_SECONDS);
  const maximum = Math.min(trackDuration, selection.start + MAX_PREVIEW_DURATION_SECONDS);
  return {
    start: roundTime(Math.max(0, selection.start)),
    end: roundTime(Math.min(Math.max(selection.end, minimum), maximum)),
  };
}

export function isValidPreviewSelection(selection: PreviewSelection): boolean {
  const duration = selection.end - selection.start;
  return duration >= MIN_PREVIEW_DURATION_SECONDS && duration <= MAX_PREVIEW_DURATION_SECONDS;
}

export function createWaveformPeaks(buffer: AudioBuffer, count = 180): number[] {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  const blockSize = Math.max(1, Math.floor(buffer.length / count));
  return Array.from({ length: count }, (_, index) => {
    const start = index * blockSize;
    const end = Math.min(buffer.length, start + blockSize);
    let maximum = 0;
    for (let sample = start; sample < end; sample += Math.max(1, Math.floor(blockSize / 32))) {
      for (const channel of channels) maximum = Math.max(maximum, Math.abs(channel[sample] ?? 0));
    }
    return Math.max(0.04, maximum);
  });
}
