import type { PreviewAudioSaveIntent } from "./audioPreview.types";

export type PreviewAudioSaveStage = "upload" | "profile-update";

export class PreviewAudioSaveError extends Error {
  readonly stage: PreviewAudioSaveStage;

  constructor(
    stage: PreviewAudioSaveStage,
    options?: ErrorOptions,
  ) {
    super(
      stage === "upload"
        ? "The preview clip could not be uploaded."
        : "The profile could not be updated after uploading the preview clip.",
      options,
    );
    this.name = "PreviewAudioSaveError";
    this.stage = stage;
  }
}

interface SavePreviewAudioOptions {
  intent: PreviewAudioSaveIntent | undefined;
  fallbackRemoteUrl: string | null;
  userId: string;
  profileId: string;
  createPath: (userId: string, profileId: string) => string;
  upload: (path: string, clip: Blob) => Promise<string>;
  remove: (path: string) => Promise<void>;
  updateProfile: (previewUrl: string | null) => Promise<void>;
}

export async function savePreviewAudio({
  intent,
  fallbackRemoteUrl,
  userId,
  profileId,
  createPath,
  upload,
  remove,
  updateProfile,
}: SavePreviewAudioOptions): Promise<string | null> {
  let nextUrl = intent?.externalUrl ??
    (intent?.removeExisting
      ? null
      : intent?.existingRemoteUrl ?? fallbackRemoteUrl);
  let uploadedPath: string | null = null;

  if (intent?.generatedClipBlob) {
    try {
      uploadedPath = createPath(userId, profileId);
      nextUrl = await upload(uploadedPath, intent.generatedClipBlob);
    } catch (cause) {
      throw new PreviewAudioSaveError("upload", { cause });
    }
  }

  try {
    await updateProfile(nextUrl);
  } catch (cause) {
    if (uploadedPath) {
      try {
        await remove(uploadedPath);
      } catch (cleanupError) {
        console.error("Failed to clean up orphaned preview upload", cleanupError);
      }
    }
    throw new PreviewAudioSaveError("profile-update", { cause });
  }

  return nextUrl;
}
