import { describe, expect, it } from "vitest";
import { createReleaseGradient, FALLBACK_RELEASE_GRADIENT } from "./useColorExtractor";

describe("createReleaseGradient", () => {
  it("creates controlled dark stops from bright artwork colors", () => {
    const gradient = createReleaseGradient(["#f7ed12"]);
    expect(gradient.start).toMatch(/^hsl\(/);
    expect(gradient.end).toBe("#111111");
    expect(gradient.start).not.toContain(" 90%");
    expect(gradient.waveformAccent).toMatch(/^hsl\(/);
    expect(gradient.waveformAccent).not.toBe(gradient.start);
  });

  it("falls back for unusably white and black palettes", () => {
    expect(createReleaseGradient(["#ffffff", "#000000"])).toEqual(FALLBACK_RELEASE_GRADIENT);
  });
});
