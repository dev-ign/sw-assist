import { PLATFORM_LABELS, RELEASE_TYPES, SOCIAL_PLATFORMS } from "../../lib/constants";
import type { Link, Profile, ReleaseType } from "../../types/database";

const SAFE_LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isSafeExternalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ||
      (url.protocol === "http:" && SAFE_LOCAL_HOSTS.has(url.hostname));
  } catch {
    return false;
  }
}

export function formatReleaseType(value: ReleaseType | null): string | null {
  if (!value) return null;
  return RELEASE_TYPES.find((option) => option.value === value)?.label ?? null;
}

export function formatReleaseDate(value: string | null, now = new Date()): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) return null;

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    ...(year === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
}

export function buildReleaseMetadata(profile: Profile, now = new Date()): string[] {
  return [
    formatReleaseType(profile.release_type),
    formatReleaseDate(profile.release_date, now),
    profile.is_latest_release ? "Latest Release" : null,
  ].filter((item): item is string => Boolean(item));
}

export function getReleaseTitle(profile: Profile): string {
  return profile.release_title?.trim() ||
    profile.page_settings?.hero_label?.trim() ||
    profile.artist_name?.trim() ||
    "Untitled Release";
}

export function getStreamingLinks(links: Link[]): Link[] {
  return links.filter((link) =>
    !isSocialLink(link) && isSafeExternalUrl(link.url),
  );
}

export function getSocialLinks(links: Link[]): Link[] {
  return links.filter((link) =>
    isSocialLink(link) && isSafeExternalUrl(link.url),
  );
}

export function isSocialLink(link: Pick<Link, "platform" | "url">): boolean {
  if (SOCIAL_PLATFORMS.has(link.platform)) return true;
  if (link.platform !== "youtube") return false;
  try {
    const path = new URL(link.url).pathname.toLowerCase();
    return path.startsWith("/@") || path.startsWith("/channel/") ||
      path.startsWith("/c/") || path.startsWith("/user/");
  } catch {
    return false;
  }
}

export function getPlatformLabel(link: Pick<Link, "platform" | "label">): string {
  if (link.label && link.label !== link.platform) return link.label;
  return PLATFORM_LABELS[link.platform] ?? "Link";
}
