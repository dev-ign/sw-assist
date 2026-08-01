import { describe, expect, it } from "vitest";
import {
  MAX_AUDIO_SOURCE_BYTES,
  MAX_PREVIEW_DURATION_SECONDS,
  MIN_PREVIEW_DURATION_SECONDS,
} from "./audioPreview.constants";
import {
  clampSelection,
  formatAudioTime,
  getDefaultPreviewSelection,
  isValidPreviewSelection,
  validateAudioFile,
} from "./audioPreview.utils";

describe("audio preview validation", () => {
  it("requires both a supported MIME type and extension", () => {
    expect(validateAudioFile({ name: "song.mp3", type: "audio/mpeg", size: 100 })).toBeNull();
    expect(validateAudioFile({ name: "song.exe", type: "audio/mpeg", size: 100 })).toMatch(/format/i);
    expect(validateAudioFile({ name: "song.mp3", type: "application/octet-stream", size: 100 })).toMatch(/format/i);
  });

  it("rejects source files above the memory-safe size limit", () => {
    expect(validateAudioFile({
      name: "song.wav",
      type: "audio/wav",
      size: MAX_AUDIO_SOURCE_BYTES + 1,
    })).toMatch(/50 MB/i);
  });
});

describe("audio preview selection", () => {
  it("defaults to the entire valid short source or 30 seconds for long audio", () => {
    expect(getDefaultPreviewSelection(18)).toEqual({ start: 0, end: 18 });
    expect(getDefaultPreviewSelection(120)).toEqual({ start: 0, end: 30 });
  });

  it("reports sources shorter than the minimum as invalid", () => {
    const selection = getDefaultPreviewSelection(7.9);
    expect(isValidPreviewSelection(selection)).toBe(false);
  });

  it("enforces minimum, maximum, and handle crossing rules", () => {
    expect(clampSelection({ start: 25, end: 30 }, 120, "start")).toEqual({ start: 22, end: 30 });
    expect(clampSelection({ start: 0, end: 90 }, 120, "end")).toEqual({ start: 0, end: 30 });
    expect(isValidPreviewSelection({ start: 0, end: MIN_PREVIEW_DURATION_SECONDS })).toBe(true);
    expect(isValidPreviewSelection({ start: 0, end: MAX_PREVIEW_DURATION_SECONDS })).toBe(true);
  });

  it("moves a whole selection without changing duration and clamps track boundaries", () => {
    expect(clampSelection({ start: 10, end: 30 }, 60, "region", -40)).toEqual({ start: 0, end: 20 });
    expect(clampSelection({ start: 10, end: 30 }, 60, "region", 80)).toEqual({ start: 40, end: 60 });
  });

  it("formats time consistently", () => {
    expect(formatAudioTime(72.34)).toBe("1:12.3");
  });
});
