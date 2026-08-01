// @vitest-environment happy-dom

import { describe, expect, it, vi } from "vitest";
import { PreviewAudioSaveError, savePreviewAudio } from "./savePreviewAudio";

const generatedIntent = {
  generatedClipBlob: new Blob(["preview"], { type: "audio/wav" }),
  externalUrl: null,
  existingRemoteUrl: "https://storage.test/track-previews/user-1/user-1/old.wav",
  removeExisting: true,
};

describe("savePreviewAudio", () => {
  it("uploads only the generated clip and passes its URL to the profile update", async () => {
    const updateProfile = vi.fn(async () => undefined);
    const remove = vi.fn(async () => undefined);

    const result = await savePreviewAudio({
      intent: generatedIntent,
      fallbackRemoteUrl: null,
      userId: "user-1",
      profileId: "user-1",
      createPath: () => "user-1/user-1/new.wav",
      upload: vi.fn(async () => "https://storage.test/track-previews/user-1/user-1/new.wav"),
      remove,
      updateProfile,
    });

    expect(result).toBe("https://storage.test/track-previews/user-1/user-1/new.wav");
    expect(updateProfile).toHaveBeenCalledWith(result);
    expect(remove).not.toHaveBeenCalled();
  });

  it("deletes the new orphan and preserves the old preview when the profile update fails", async () => {
    const remove = vi.fn(async () => undefined);

    await expect(savePreviewAudio({
      intent: generatedIntent,
      fallbackRemoteUrl: null,
      userId: "user-1",
      profileId: "user-1",
      createPath: () => "user-1/user-1/new.wav",
      upload: vi.fn(async () => "https://storage.test/track-previews/user-1/user-1/new.wav"),
      remove,
      updateProfile: vi.fn(async () => { throw new Error("database unavailable"); }),
    })).rejects.toMatchObject({ stage: "profile-update" } satisfies Partial<PreviewAudioSaveError>);

    expect(remove).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledWith("user-1/user-1/new.wav");
    expect(remove).not.toHaveBeenCalledWith("user-1/user-1/old.wav");
  });
});
