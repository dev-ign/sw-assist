export const RESERVED_PUBLIC_HANDLES = new Set([
  "signup",
  "login",
  "logout",
  "onboarding",
  "dashboard",
  "page",
  "epk",
  "analytics",
  "profile",
  "settings",
  "account",
  "admin",
  "api",
  "auth",
  "support",
  "help",
  "privacy",
  "terms",
]);

export const PUBLIC_ARTIST_ROUTE_PATTERN = "/:handle";
export const PUBLIC_EPK_ROUTE_PATTERN = "/:handle/epk";

export interface PublicArtistIdentity {
  handle: string;
}

export interface PublicUrlOptions {
  origin?: string;
}

export type PublicHandleValidationResult =
  | { valid: true; handle: string }
  | {
      valid: false;
      handle: string;
      reason:
        | "required"
        | "too_short"
        | "too_long"
        | "invalid_format"
        | "reserved";
      message: string;
    };

export function normalizePublicHandle(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function validatePublicHandle(
  value: string,
): PublicHandleValidationResult {
  const handle = normalizePublicHandle(value);

  if (!handle) {
    return { valid: false, handle, reason: "required", message: "A public handle is required." };
  }
  if (handle.length < 3) {
    return { valid: false, handle, reason: "too_short", message: "Use at least 3 characters." };
  }
  if (handle.length > 40) {
    return { valid: false, handle, reason: "too_long", message: "Use no more than 40 characters." };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
    return {
      valid: false,
      handle,
      reason: "invalid_format",
      message: "Use lowercase letters, numbers, and single hyphens only.",
    };
  }
  if (RESERVED_PUBLIC_HANDLES.has(handle)) {
    return { valid: false, handle, reason: "reserved", message: "That public handle is reserved." };
  }

  return { valid: true, handle };
}

function getValidatedHandle(identity: PublicArtistIdentity): string {
  const validation = validatePublicHandle(identity.handle);
  if (!validation.valid) throw new Error(validation.message);
  return validation.handle;
}

export function getArtistPagePath(identity: PublicArtistIdentity): string {
  return `/${getValidatedHandle(identity)}`;
}

export function getEpkPath(identity: PublicArtistIdentity): string {
  return `${getArtistPagePath(identity)}/epk`;
}

function getOrigin(options?: PublicUrlOptions): string {
  const origin =
    options?.origin ??
    (typeof window !== "undefined" ? window.location.origin : "");
  return origin.replace(/\/+$/, "");
}

export function getArtistPageUrl(
  identity: PublicArtistIdentity,
  options?: PublicUrlOptions,
): string {
  return `${getOrigin(options)}${getArtistPagePath(identity)}`;
}

export function getEpkUrl(
  identity: PublicArtistIdentity,
  options?: PublicUrlOptions,
): string {
  return `${getOrigin(options)}${getEpkPath(identity)}`;
}
