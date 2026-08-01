export type PreviewAudioSource =
  | "none"
  | "detected-preview"
  | "uploaded-file"
  | "existing-preview"
  | "external-url";

export type AudioPreviewStatus =
  | "idle"
  | "loading-source"
  | "ready"
  | "generating"
  | "clip-ready"
  | "uploading"
  | "error";

export interface PreviewSelection {
  start: number;
  end: number;
}

export interface PreviewAudioSaveIntent {
  generatedClipBlob: Blob | null;
  externalUrl: string | null;
  existingRemoteUrl: string | null;
  removeExisting: boolean;
}

export interface AudioPreviewEditorHandle {
  getSaveIntent(): PreviewAudioSaveIntent;
  getValidationError(): string | null;
  loadDetectedPreview(url: string): void;
  markSaved(remoteUrl: string | null): void;
  setUploading(uploading: boolean): void;
}
