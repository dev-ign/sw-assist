import { describe, expect, it } from "vitest";
import { encodeAudioBufferSelectionAsWav } from "./encodeWav";

function fakeAudioBuffer(): AudioBuffer {
  const channels = [
    new Float32Array([0, 0.5, -0.5, 1, -1, 0, 0.25, -0.25]),
    new Float32Array([0, -0.5, 0.5, -1, 1, 0, -0.25, 0.25]),
  ];
  return {
    length: 8,
    duration: 2,
    numberOfChannels: 2,
    sampleRate: 4,
    getChannelData: (channel: number) => channels[channel],
  } as AudioBuffer;
}

describe("WAV preview encoding", () => {
  it("slices exact samples and writes a valid stereo PCM WAV header", async () => {
    const blob = encodeAudioBufferSelectionAsWav(fakeAudioBuffer(), 0.5, 1.5);
    const view = new DataView(await blob.arrayBuffer());
    const text = (offset: number, length: number) =>
      String.fromCharCode(...Array.from({ length }, (_, index) => view.getUint8(offset + index)));

    expect(blob.type).toBe("audio/wav");
    expect(text(0, 4)).toBe("RIFF");
    expect(text(8, 4)).toBe("WAVE");
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(4);
    expect(view.getUint32(40, true)).toBe(16);
    expect(blob.size).toBe(60);
  });
});
