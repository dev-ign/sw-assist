import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("crypto", { randomUUID: () => "11111111-2222-4333-8444-555555555555" });

vi.mock("../supabase", () => ({ supabase: {} }));

import { createPreviewStoragePath, getOwnedPreviewPath } from "./previewStorage";

describe("preview storage paths", () => {
  it("uses an owner/profile/random UUID path", () => {
    expect(createPreviewStoragePath("user-1", "user-1")).toBe(
      "user-1/user-1/11111111-2222-4333-8444-555555555555.wav",
    );
  });

  it("only accepts an owned track-preview public URL for cleanup", () => {
    const owned = "https://project.supabase.co/storage/v1/object/public/track-previews/user-1/user-1/clip.wav";
    expect(getOwnedPreviewPath(owned, "user-1")).toBe("user-1/user-1/clip.wav");
    expect(getOwnedPreviewPath(owned, "user-2")).toBeNull();
    expect(getOwnedPreviewPath("https://example.com/clip.wav", "user-1")).toBeNull();
  });
});
