import { ODESLI_PLATFORM_MAP } from "../../lib/constants";
import type { ReleaseType } from "../../types/database";
import { isSafeExternalUrl } from "../public/releasePage.utils";

export interface DetectedPlatformLink {
  providerKey: string;
  platform: string;
  label: string;
  url: string;
}

export interface DetectedReleaseMetadata {
  entityId: string | null;
  title: string | null;
  artistName: string | null;
  releaseType: ReleaseType | null;
  releaseDate: string | null;
  artworkUrl: string | null;
  previewAudioUrl: string | null;
  links: DetectedPlatformLink[];
}

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as JsonObject
    : null;
}

function safeText(value: unknown, maxLength = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : null;
}

function safeUrl(value: unknown): string | null {
  const text = safeText(value, 2_000);
  return text && isSafeExternalUrl(text) ? text : null;
}

function isoDate(value: unknown): string | null {
  const text = safeText(value, 32);
  if (!text) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return null;
  const normalized = `${match[1]}-${match[2]}-${match[3]}`;
  const [year, month, day] = normalized.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
    ? normalized
    : null;
}

function releaseType(value: unknown): ReleaseType | null {
  const normalized = safeText(value, 30)?.toLowerCase();
  switch (normalized) {
    case "song":
    case "track":
    case "single":
      return "single";
    case "ep":
      return "ep";
    case "album":
      return "album";
    case "mixtape":
      return "mixtape";
    default:
      return null;
  }
}

function firstSafeUrl(objects: JsonObject[], keys: string[]): string | null {
  for (const object of objects) {
    for (const key of keys) {
      const candidate = safeUrl(object[key]);
      if (candidate) return candidate;
    }
  }
  return null;
}

function firstDate(objects: JsonObject[]): string | null {
  const keys = ["releaseDate", "release_date", "releaseDateTime", "date"];
  for (const object of objects) {
    for (const key of keys) {
      const candidate = isoDate(object[key]);
      if (candidate) return candidate;
    }
  }
  return null;
}

export function mapOdesliResponseToReleaseMetadata(value: unknown): DetectedReleaseMetadata {
  const root = asObject(value) ?? {};
  const entityId = safeText(root.entityUniqueId, 300);
  const entities = asObject(root.entitiesByUniqueId) ?? {};
  const primaryEntity = entityId ? asObject(entities[entityId]) : null;
  const entityObjects = Object.values(entities)
    .map(asObject)
    .filter((entity): entity is JsonObject => Boolean(entity));
  const metadataObjects = primaryEntity
    ? [primaryEntity, ...entityObjects.filter((entity) => entity !== primaryEntity), root]
    : [...entityObjects, root];

  const linksByPlatform = asObject(root.linksByPlatform) ?? {};
  const links: DetectedPlatformLink[] = [];
  const seen = new Set<string>();

  for (const [providerKey, mapping] of Object.entries(ODESLI_PLATFORM_MAP)) {
    const providerLink = asObject(linksByPlatform[providerKey]);
    const url = safeUrl(providerLink?.url);
    if (!url) continue;
    const dedupeKey = `${mapping.platform}:${mapping.label.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    links.push({ providerKey, ...mapping, url });
  }

  return {
    entityId,
    title: safeText(primaryEntity?.title, 160),
    artistName: safeText(primaryEntity?.artistName, 160),
    releaseType: releaseType(primaryEntity?.type),
    releaseDate: firstDate(metadataObjects),
    artworkUrl: firstSafeUrl(metadataObjects, ["thumbnailUrl", "artworkUrl", "artwork_url"]),
    previewAudioUrl: firstSafeUrl(metadataObjects, [
      "preview",
      "previewUrl",
      "preview_url",
      "audioPreview",
      "audioPreviewUrl",
      "sample",
      "sampleUrl",
    ]),
    links,
  };
}

export type FieldSource = "initial" | "detected" | "manual";

export function shouldApplyDetectedValue(currentValue: string, source: FieldSource): boolean {
  return !currentValue.trim() || source === "detected";
}
