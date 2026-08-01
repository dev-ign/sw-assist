import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

let activeAudio: HTMLAudioElement | null = null;

interface ReleasePreviewPlayerProps {
  src: string;
  title: string;
  onPlay?: () => void;
}

export function ReleasePreviewPlayer({ src, title, onPlay }: ReleasePreviewPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const audio = new Audio(src);
    audio.preload = "metadata";
    audioRef.current = audio;
    const stop = () => setPlaying(false);
    const fail = () => {
      setFailed(true);
      setPlaying(false);
    };
    audio.addEventListener("ended", stop);
    audio.addEventListener("pause", stop);
    audio.addEventListener("error", fail);

    return () => {
      audio.pause();
      audio.removeEventListener("ended", stop);
      audio.removeEventListener("pause", stop);
      audio.removeEventListener("error", fail);
      if (activeAudio === audio) activeAudio = null;
      audioRef.current = null;
    };
  }, [src]);

  async function toggle() {
    const audio = audioRef.current;
    if (!audio || failed) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }

    if (activeAudio && activeAudio !== audio) activeAudio.pause();
    activeAudio = audio;
    try {
      await audio.play();
      setPlaying(true);
      onPlay?.();
    } catch {
      setFailed(true);
      setPlaying(false);
    }
  }

  if (failed) return null;

  return (
    <button
      type="button"
      onClick={toggle}
      className="release-preview-player"
      aria-label={`${playing ? "Pause" : "Play"} preview of ${title}`}
      aria-pressed={playing}
    >
      {playing ? <Pause aria-hidden="true" size={23} fill="currentColor" /> : <Play aria-hidden="true" size={24} fill="currentColor" />}
    </button>
  );
}
