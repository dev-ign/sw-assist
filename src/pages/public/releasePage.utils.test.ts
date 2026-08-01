import { describe, expect, it } from "vitest";
import type { Link, Profile } from "../../types/database";
import {
  buildReleaseMetadata,
  formatReleaseDate,
  formatReleaseType,
  getSocialLinks,
  getStreamingLinks,
  isSafeExternalUrl,
} from "./releasePage.utils";

const link = (id: string, platform: string, url: string): Link => ({
  id,
  profile_id: "profile-1",
  platform,
  label: platform,
  url,
  icon: null,
  display_order: 0,
  is_visible: true,
  click_count: 0,
  created_at: "2026-01-01T00:00:00Z",
});

const profile = {
  release_type: "single",
  release_date: "2026-02-16",
  is_latest_release: true,
} as Profile;

describe("release page formatting", () => {
  it("formats release types and date-only values without UTC parsing", () => {
    expect(formatReleaseType("ep")).toBe("EP");
    expect(formatReleaseDate("2026-02-16", new Date(2026, 7, 1))).toMatch(/Feb 16/);
  });

  it("builds metadata without dangling separators", () => {
    expect(buildReleaseMetadata(profile, new Date(2026, 7, 1))).toEqual([
      "Single",
      expect.stringMatching(/Feb 16/),
      "Latest Release",
    ]);
    expect(buildReleaseMetadata({ ...profile, release_date: null, is_latest_release: false })).toEqual(["Single"]);
  });
});

describe("release links", () => {
  const links = [
    link("spotify", "spotify", "https://open.spotify.com/track/123"),
    link("instagram", "instagram", "https://instagram.com/artist"),
    link("youtube-track", "youtube", "https://youtube.com/watch?v=123"),
    link("youtube-channel", "youtube", "https://youtube.com/@artist"),
  ];

  it("separates streaming links from social and channel links", () => {
    expect(getStreamingLinks(links).map(({ id }) => id)).toEqual(["spotify", "youtube-track"]);
    expect(getSocialLinks(links).map(({ id }) => id)).toEqual(["instagram", "youtube-channel"]);
  });

  it("rejects unsafe schemes but permits HTTPS and localhost development URLs", () => {
    expect(isSafeExternalUrl("https://example.com/audio.mp3")).toBe(true);
    expect(isSafeExternalUrl("http://localhost:5173/audio.mp3")).toBe(true);
    expect(isSafeExternalUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalUrl("data:audio/mp3;base64,abc")).toBe(false);
  });
});
