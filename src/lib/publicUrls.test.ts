import { describe, expect, it } from "vitest";
import { matchRoutes, type RouteObject } from "react-router-dom";
import {
  getArtistPagePath,
  getArtistPageUrl,
  getEpkPath,
  getEpkUrl,
  normalizePublicHandle,
  PUBLIC_ARTIST_ROUTE_PATTERN,
  PUBLIC_EPK_ROUTE_PATTERN,
  validatePublicHandle,
} from "./publicUrls";

describe("normalizePublicHandle", () => {
  it.each([
    ["Jona Ferreira", "jona-ferreira"],
    ["  JONA  ", "jona"],
    ["José Música", "jose-musica"],
    ["Artist___Name", "artist-name"],
    ["artist///page", "artist-page"],
    ["--artist--", "artist"],
    ["", ""],
  ])("normalizes %j", (input, expected) => {
    expect(normalizePublicHandle(input)).toBe(expected);
  });
});

describe("validatePublicHandle", () => {
  it("accepts a valid lowercase handle", () => {
    expect(validatePublicHandle("jona-music")).toEqual({
      valid: true,
      handle: "jona-music",
    });
  });

  it.each([
    ["", "required"],
    ["ab", "too_short"],
    ["a".repeat(41), "too_long"],
    ["admin", "reserved"],
    ["Jona", "invalid_format"],
    ["-jona", "invalid_format"],
    ["jona-", "invalid_format"],
    ["jona/music", "invalid_format"],
  ] as const)("rejects %j as %s", (input, reason) => {
    const result = validatePublicHandle(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toBe(reason);
  });
});

describe("canonical public URLs", () => {
  it("builds canonical paths", () => {
    expect(getArtistPagePath({ handle: "jona" })).toBe("/jona");
    expect(getEpkPath({ handle: "jona" })).toBe("/jona/epk");
  });

  it.each([
    "https://smallworldassist.com",
    "https://smallworldassist.com/",
  ])("builds absolute URLs without duplicate slashes from %s", (origin) => {
    expect(getArtistPageUrl({ handle: "jona" }, { origin })).toBe(
      "https://smallworldassist.com/jona",
    );
    expect(getEpkUrl({ handle: "jona" }, { origin })).toBe(
      "https://smallworldassist.com/jona/epk",
    );
  });
});

describe("public route resolution", () => {
  const routes: RouteObject[] = [
    { path: "/dashboard", id: "dashboard" },
    { path: "/profile/edit", id: "profile-edit" },
    { path: "/login", id: "login" },
    { path: "/epk", id: "epk-editor" },
    { path: PUBLIC_EPK_ROUTE_PATTERN, id: "public-epk" },
    { path: PUBLIC_ARTIST_ROUTE_PATTERN, id: "artist-page" },
    { path: "/:legacyArtistSlug/:legacyPageSlug", id: "legacy" },
  ];

  it.each([
    ["/jona", "artist-page"],
    ["/jona/epk", "public-epk"],
    ["/dashboard", "dashboard"],
    ["/profile/edit", "profile-edit"],
    ["/login", "login"],
    ["/epk", "epk-editor"],
  ])("routes %s to %s", (pathname, expectedId) => {
    const matches = matchRoutes(routes, pathname);
    expect(matches?.at(-1)?.route.id).toBe(expectedId);
  });
});
