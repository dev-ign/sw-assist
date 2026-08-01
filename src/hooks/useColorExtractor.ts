import { useEffect, useState } from "react";
import { getPaletteSync } from "colorthief";

export interface ReleaseGradientColors {
  start: string;
  mid: string;
  end: "#111111";
  waveformAccent: string;
}

export const FALLBACK_RELEASE_GRADIENT: ReleaseGradientColors = {
  start: "#363d42",
  mid: "#262727",
  end: "#111111",
  waveformAccent: "hsl(262 83% 62%)",
};

const colorCache = new Map<string, ReleaseGradientColors>();

function normalizeHex(hex: string): string | null {
  const value = hex.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  return `#${value.toLowerCase()}`;
}

function hexToRgb(hex: string) {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

function rgbToHsl(r: number, g: number, b: number) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;
  if (delta) {
    if (max === red) hue = 60 * (((green - blue) / delta) % 6);
    else if (max === green) hue = 60 * ((blue - red) / delta + 2);
    else hue = 60 * ((red - green) / delta + 4);
  }
  if (hue < 0) hue += 360;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  return { h: hue, s: saturation * 100, l: lightness * 100 };
}

export function createReleaseGradient(hexCandidates: string[]): ReleaseGradientColors {
  const usable = hexCandidates
    .map((hex) => ({ hex, rgb: hexToRgb(hex) }))
    .filter((entry): entry is { hex: string; rgb: { r: number; g: number; b: number } } => Boolean(entry.rgb))
    .map((entry) => ({ ...entry, hsl: rgbToHsl(entry.rgb.r, entry.rgb.g, entry.rgb.b) }))
    .find(({ hsl }) => hsl.l >= 12 && hsl.l <= 88);

  if (!usable) return FALLBACK_RELEASE_GRADIENT;
  const saturation = Math.min(42, Math.max(10, usable.hsl.s * 0.58));
  const startLightness = Math.min(28, Math.max(20, usable.hsl.l * 0.46));
  const midLightness = Math.min(19, Math.max(14, startLightness * 0.7));

  return {
    start: `hsl(${Math.round(usable.hsl.h)} ${Math.round(saturation)}% ${Math.round(startLightness)}%)`,
    mid: `hsl(${Math.round(usable.hsl.h)} ${Math.round(saturation * 0.55)}% ${Math.round(midLightness)}%)`,
    end: "#111111",
    waveformAccent: `hsl(${Math.round(usable.hsl.h)} ${Math.round(Math.max(68, Math.min(88, usable.hsl.s * 1.15)))}% ${Math.round(Math.max(50, Math.min(62, usable.hsl.l)))}%)`,
  };
}

export function useColorExtractor(imageUrl: string | null | undefined) {
  const [result, setResult] = useState<{ url: string; colors: ReleaseGradientColors } | null>(null);

  useEffect(() => {
    if (!imageUrl) return;

    const cached = colorCache.get(imageUrl);
    if (cached) {
      queueMicrotask(() => setResult({ url: imageUrl, colors: cached }));
      return;
    }

    let active = true;
    const img = new Image();
    img.crossOrigin = "anonymous";

    const finish = (next: ReleaseGradientColors) => {
      if (!active) return;
      colorCache.set(imageUrl, next);
      setResult({ url: imageUrl, colors: next });
    };

    img.onload = () => {
      try {
        const palette = getPaletteSync(img, { colorCount: 6 });
        finish(createReleaseGradient((palette ?? []).map((color) => color.hex())));
      } catch {
        finish(FALLBACK_RELEASE_GRADIENT);
      }
    };
    img.onerror = () => finish(FALLBACK_RELEASE_GRADIENT);
    img.src = imageUrl;
    if (img.complete && img.naturalWidth > 0) img.onload(new Event("load"));

    return () => {
      active = false;
      img.onload = null;
      img.onerror = null;
    };
  }, [imageUrl]);

  const colors = imageUrl && result?.url === imageUrl
    ? result.colors
    : FALLBACK_RELEASE_GRADIENT;
  return { colors, loading: Boolean(imageUrl && result?.url !== imageUrl) };
}
