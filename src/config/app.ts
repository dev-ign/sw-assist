function normalizeOrigin(value: string): string {
  return value.replace(/\/+$/, "");
}

export const PUBLIC_APP_ORIGIN = normalizeOrigin(
  import.meta.env.VITE_PUBLIC_APP_URL ||
    (typeof window !== "undefined" ? window.location.origin : ""),
);
