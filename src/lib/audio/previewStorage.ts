import { supabase } from "../supabase";

export const PREVIEW_BUCKET = "track-previews";

export function createPreviewStoragePath(userId: string, profileId: string): string {
  return `${userId}/${profileId}/${crypto.randomUUID()}.wav`;
}

export async function uploadPreviewClip(path: string, blob: Blob): Promise<string> {
  const { error } = await supabase.storage.from(PREVIEW_BUCKET).upload(path, blob, {
    contentType: "audio/wav",
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  return supabase.storage.from(PREVIEW_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function removePreviewClip(path: string): Promise<void> {
  const { error } = await supabase.storage.from(PREVIEW_BUCKET).remove([path]);
  if (error) throw error;
}

export function getOwnedPreviewPath(url: string | null, userId: string): string | null {
  if (!url) return null;
  try {
    const marker = `/storage/v1/object/public/${PREVIEW_BUCKET}/`;
    const parsed = new URL(url);
    const index = parsed.pathname.indexOf(marker);
    if (index < 0) return null;
    const path = decodeURIComponent(parsed.pathname.slice(index + marker.length));
    return path.startsWith(`${userId}/${userId}/`) ? path : null;
  } catch {
    return null;
  }
}
