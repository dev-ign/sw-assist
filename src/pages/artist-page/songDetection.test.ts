import { describe, expect, it } from "vitest";
import {
  mapOdesliResponseToReleaseMetadata,
  shouldApplyDetectedValue,
} from "./songDetection";

describe("song detection mapping", () => {
  it("normalizes release metadata and supported provider links", () => {
    const result = mapOdesliResponseToReleaseMetadata({
      entityUniqueId: "spotify:track:123",
      entitiesByUniqueId: {
        "spotify:track:123": {
          title: "Fria",
          artistName: "Jona Ferreira",
          type: "song",
          releaseDate: "2026-02-16T00:00:00Z",
          thumbnailUrl: "https://assets.example/fria.jpg",
          previewUrl: "https://assets.example/fria.mp3",
        },
      },
      linksByPlatform: {
        spotify: { url: "https://open.spotify.com/track/123" },
        appleMusic: { url: "https://music.apple.com/us/album/fria/123" },
        youtubeMusic: { url: "https://music.youtube.com/watch?v=123" },
      },
    });

    expect(result).toMatchObject({
      entityId: "spotify:track:123",
      title: "Fria",
      artistName: "Jona Ferreira",
      releaseType: "single",
      releaseDate: "2026-02-16",
      artworkUrl: "https://assets.example/fria.jpg",
      previewAudioUrl: "https://assets.example/fria.mp3",
    });
    expect(result.links.map(({ platform, label }) => ({ platform, label }))).toEqual([
      { platform: "spotify", label: "Spotify" },
      { platform: "apple_music", label: "Apple Music" },
      { platform: "youtube", label: "YouTube Music" },
    ]);
    expect(result).not.toHaveProperty("isLatestRelease");
  });

  it("treats unavailable or unsafe optional provider fields as missing", () => {
    const result = mapOdesliResponseToReleaseMetadata({
      entityUniqueId: "entity-1",
      entitiesByUniqueId: {
        "entity-1": {
          title: "Fria",
          type: "song",
          releaseDate: "not-a-date",
          previewUrl: "javascript:alert(1)",
        },
      },
      linksByPlatform: {},
    });

    expect(result.releaseDate).toBeNull();
    expect(result.previewAudioUrl).toBeNull();
    expect(result.artworkUrl).toBeNull();
  });

  it("preserves manual fields but allows empty or previously detected values", () => {
    expect(shouldApplyDetectedValue("", "manual")).toBe(true);
    expect(shouldApplyDetectedValue("Old detection", "detected")).toBe(true);
    expect(shouldApplyDetectedValue("Artist edit", "manual")).toBe(false);
  });
});
