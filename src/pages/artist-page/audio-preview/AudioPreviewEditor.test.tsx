// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";
import { createRef } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioPreviewEditorHandle } from "../../../lib/audio/audioPreview.types";
import { AudioPreviewEditor } from "./AudioPreviewEditor";

const createObjectURL = vi.fn(() => "blob:preview-audio");
const revokeObjectURL = vi.fn();

const decodedBuffer = {
  length: 40,
  duration: 40,
  numberOfChannels: 1,
  sampleRate: 1,
  getChannelData: () => new Float32Array(40).fill(0.5),
} as unknown as AudioBuffer;

class MockAudioContext {
  decodeAudioData = vi.fn(async () => decodedBuffer);
  close = vi.fn(async () => undefined);
}

beforeEach(() => {
  vi.stubGlobal("AudioContext", MockAudioContext);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AudioPreviewEditor", () => {
  it("shows the upload fallback and an existing persisted preview", () => {
    render(
      <AudioPreviewEditor
        existingPreviewUrl="https://assets.example/preview.wav"
        waveformAccent="hsl(220 80% 60%)"
        onDirty={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Upload song or preview audio")).toBeInTheDocument();
    expect(screen.getByText("Current preview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit this saved preview" })).toBeInTheDocument();
  });

  it("supports a validated external URL as an advanced fallback", async () => {
    const ref = createRef<AudioPreviewEditorHandle>();
    render(
      <AudioPreviewEditor
        ref={ref}
        existingPreviewUrl={null}
        waveformAccent="hsl(220 80% 60%)"
        onDirty={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Use an external preview URL instead" }));
    const input = await screen.findByPlaceholderText("https://…/preview.mp3");
    fireEvent.change(input, { target: { value: "https://assets.test/fria.mp3" } });

    expect(ref.current?.getValidationError()).toBeNull();
    expect(ref.current?.getSaveIntent()).toMatchObject({
      externalUrl: "https://assets.test/fria.mp3",
    });
  });

  it("creates a local clip without uploading and exposes keyboard sliders", async () => {
    const ref = createRef<AudioPreviewEditorHandle>();
    const onDirty = vi.fn();
    render(
      <AudioPreviewEditor
        ref={ref}
        existingPreviewUrl={null}
        waveformAccent="hsl(220 80% 60%)"
        onDirty={onDirty}
      />,
    );

    const file = new File([new Uint8Array([1, 2, 3])], "song.wav", { type: "audio/wav" });
    fireEvent.change(screen.getByLabelText("Upload song or preview audio"), {
      target: { files: [file] },
    });

    const start = await screen.findByRole("slider", { name: "Preview start time" });
    const end = screen.getByRole("slider", { name: "Preview end time" });
    expect(start).toHaveAttribute("aria-valuenow", "0");
    expect(end).toHaveAttribute("aria-valuenow", "30");

    fireEvent.keyDown(start, { key: "ArrowRight" });
    expect(start).toHaveAttribute("aria-valuenow", "0.1");
    fireEvent.click(screen.getByRole("button", { name: /Create Preview Clip/i }));

    expect(await screen.findByText("Preview clip ready. This clip will be uploaded when you save the page.")).toBeInTheDocument();
    await waitFor(() => expect(ref.current?.getSaveIntent().generatedClipBlob).toBeInstanceOf(Blob));
    expect(onDirty).toHaveBeenCalled();
  });

  it("defers persisted preview removal until the form asks for save intent", () => {
    const ref = createRef<AudioPreviewEditorHandle>();
    render(
      <AudioPreviewEditor
        ref={ref}
        existingPreviewUrl="https://assets.example/preview.wav"
        waveformAccent="hsl(220 80% 60%)"
        onDirty={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(ref.current?.getSaveIntent()).toMatchObject({
      existingRemoteUrl: "https://assets.example/preview.wav",
      removeExisting: true,
    });
  });
});
