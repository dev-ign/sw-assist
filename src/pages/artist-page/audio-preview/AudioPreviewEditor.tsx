import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { Pause, Play, RotateCcw, Scissors, Upload, X } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { isSafeExternalUrl } from "../../public/releasePage.utils";
import {
  MAX_PREVIEW_DURATION_SECONDS,
  MIN_PREVIEW_DURATION_SECONDS,
} from "../../../lib/audio/audioPreview.constants";
import type {
  AudioPreviewEditorHandle,
  AudioPreviewStatus,
  PreviewAudioSource,
  PreviewSelection,
} from "../../../lib/audio/audioPreview.types";
import {
  clampSelection,
  createWaveformPeaks,
  formatAudioTime,
  getDefaultPreviewSelection,
  isValidPreviewSelection,
  validateAudioFile,
} from "../../../lib/audio/audioPreview.utils";
import { encodeAudioBufferSelectionAsWav } from "../../../lib/audio/encodeWav";

interface AudioPreviewEditorProps {
  existingPreviewUrl: string | null;
  waveformAccent: string;
  onDirty: () => void;
}

interface DragState {
  type: "start" | "end" | "region";
  pointerStartX: number;
  selection: PreviewSelection;
}

function isAudioContextAvailable() {
  return typeof AudioContext !== "undefined";
}

export const AudioPreviewEditor = forwardRef<AudioPreviewEditorHandle, AudioPreviewEditorProps>(
  function AudioPreviewEditor({ existingPreviewUrl, waveformAccent, onDirty }, ref) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const waveformRef = useRef<HTMLDivElement>(null);
    const decodedBufferRef = useRef<AudioBuffer | null>(null);
    const sourceAudioRef = useRef<HTMLAudioElement | null>(null);
    const animationFrameRef = useRef<number | null>(null);
    const ownedSourceUrlRef = useRef<string | null>(null);
    const generatedUrlRef = useRef<string | null>(null);
    const loadSequenceRef = useRef(0);
    const dragRef = useRef<DragState | null>(null);

    const [sourceType, setSourceType] = useState<PreviewAudioSource>(
      existingPreviewUrl ? "existing-preview" : "none",
    );
    const [sourceUrl, setSourceUrl] = useState<string | null>(null);
    const [duration, setDuration] = useState<number | null>(null);
    const [selection, setSelection] = useState<PreviewSelection>({ start: 0, end: 0 });
    const [peaks, setPeaks] = useState<number[]>([]);
    const [playhead, setPlayhead] = useState(0);
    const [playingMode, setPlayingMode] = useState<"full" | "selection" | null>(null);
    const [generatedClipBlob, setGeneratedClipBlob] = useState<Blob | null>(null);
    const [generatedClipUrl, setGeneratedClipUrl] = useState<string | null>(null);
    const [persistedUrl, setPersistedUrl] = useState(existingPreviewUrl);
    const [removeExisting, setRemoveExisting] = useState(false);
    const [externalUrl, setExternalUrl] = useState("");
    const [showExternalUrl, setShowExternalUrl] = useState(false);
    const [status, setStatus] = useState<AudioPreviewStatus>("idle");
    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const selectedDuration = Math.max(0, selection.end - selection.start);
    const startPercent = duration ? (selection.start / duration) * 100 : 0;
    const endPercent = duration ? (selection.end / duration) * 100 : 0;
    const selectedClipStyle = useMemo(
      () => ({
        clipPath: `inset(0 ${Math.max(0, 100 - endPercent)}% 0 ${Math.max(0, startPercent)}%)`,
        color: waveformAccent,
      }),
      [endPercent, startPercent, waveformAccent],
    );

    function revokeGeneratedUrl() {
      if (generatedUrlRef.current) URL.revokeObjectURL(generatedUrlRef.current);
      generatedUrlRef.current = null;
      setGeneratedClipUrl(null);
      setGeneratedClipBlob(null);
    }

    function stopSourcePlayback(resetToSelection = false) {
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
      sourceAudioRef.current?.pause();
      if (resetToSelection && sourceAudioRef.current) {
        sourceAudioRef.current.currentTime = selection.start;
        setPlayhead(selection.start);
      }
      setPlayingMode(null);
    }

    function clearDecodedSource() {
      stopSourcePlayback();
      decodedBufferRef.current = null;
      sourceAudioRef.current = null;
      setSourceUrl(null);
      setDuration(null);
      setPeaks([]);
      setSelection({ start: 0, end: 0 });
      setPlayhead(0);
      if (ownedSourceUrlRef.current) URL.revokeObjectURL(ownedSourceUrlRef.current);
      ownedSourceUrlRef.current = null;
    }

    async function loadSource(
      nextSource: { type: PreviewAudioSource; url?: string; file?: File },
    ) {
      const sequence = ++loadSequenceRef.current;
      clearDecodedSource();
      revokeGeneratedUrl();
      setStatus("loading-source");
      setError(null);
      setMessage("Reading audio and drawing the waveform…");

      try {
        if (!isAudioContextAvailable()) throw new Error("Audio editing is not supported in this browser.");
        let arrayBuffer: ArrayBuffer;
        let playableUrl: string;
        if (nextSource.file) {
          arrayBuffer = await nextSource.file.arrayBuffer();
          playableUrl = URL.createObjectURL(nextSource.file);
          ownedSourceUrlRef.current = playableUrl;
        } else if (nextSource.url && isSafeExternalUrl(nextSource.url)) {
          const response = await fetch(nextSource.url, { mode: "cors" });
          if (!response.ok) throw new Error("The audio service did not allow this preview to load.");
          arrayBuffer = await response.arrayBuffer();
          playableUrl = nextSource.url;
        } else {
          throw new Error("Choose a valid audio source.");
        }

        const context = new AudioContext();
        const decoded = await context.decodeAudioData(arrayBuffer.slice(0));
        await context.close();
        if (sequence !== loadSequenceRef.current) {
          if (nextSource.file) URL.revokeObjectURL(playableUrl);
          return;
        }
        if (decoded.numberOfChannels > 2) {
          throw new Error("Preview editing currently supports mono or stereo audio.");
        }
        if (decoded.duration < MIN_PREVIEW_DURATION_SECONDS) {
          throw new Error(`This audio file is shorter than the minimum ${MIN_PREVIEW_DURATION_SECONDS}-second preview.`);
        }

        decodedBufferRef.current = decoded;
        sourceAudioRef.current = new Audio(playableUrl);
        setSourceUrl(playableUrl);
        setSourceType(nextSource.type);
        setDuration(decoded.duration);
        const defaultSelection = getDefaultPreviewSelection(decoded.duration);
        setSelection(defaultSelection);
        setPlayhead(defaultSelection.start);
        setPeaks(createWaveformPeaks(decoded));
        setStatus("ready");
        setMessage("Audio ready. Choose an 8–30 second section, then create your preview clip.");
      } catch (caught) {
        if (sequence !== loadSequenceRef.current) return;
        clearDecodedSource();
        setStatus("error");
        setError(
          caught instanceof Error
            ? caught.message
            : "Your browser could not read this audio format. Try MP3, WAV, or M4A.",
        );
        setMessage(null);
      }
    }

    function selectFile(file: File | undefined) {
      if (!file) return;
      const validationError = validateAudioFile(file);
      if (validationError) {
        setStatus("error");
        setError(validationError);
        return;
      }
      setRemoveExisting(Boolean(persistedUrl));
      onDirty();
      void loadSource({ type: "uploaded-file", file });
    }

    function updatePlayhead(mode: "full" | "selection") {
      const audio = sourceAudioRef.current;
      if (!audio) return;
      const stopAt = mode === "selection" ? selection.end : duration ?? audio.duration;
      if (audio.paused || audio.currentTime >= stopAt) {
        audio.pause();
        audio.currentTime = mode === "selection" ? selection.start : 0;
        setPlayhead(audio.currentTime);
        setPlayingMode(null);
        animationFrameRef.current = null;
        return;
      }
      setPlayhead(audio.currentTime);
      animationFrameRef.current = requestAnimationFrame(() => updatePlayhead(mode));
    }

    async function play(mode: "full" | "selection") {
      const audio = sourceAudioRef.current;
      if (!audio) return;
      if (playingMode) {
        stopSourcePlayback(mode === "selection");
        return;
      }
      audio.currentTime = mode === "selection" ? selection.start : 0;
      try {
        await audio.play();
        setPlayingMode(mode);
        animationFrameRef.current = requestAnimationFrame(() => updatePlayhead(mode));
      } catch {
        setStatus("error");
        setError("Playback could not start. Try interacting with the page and play again.");
      }
    }

    async function createClip() {
      const decoded = decodedBufferRef.current;
      if (!decoded || !isValidPreviewSelection(selection)) {
        setStatus("error");
        setError("Preview must be between 8 and 30 seconds.");
        return;
      }
      stopSourcePlayback(true);
      setStatus("generating");
      setError(null);
      setMessage("Creating preview…");
      try {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const blob = encodeAudioBufferSelectionAsWav(decoded, selection.start, selection.end);
        revokeGeneratedUrl();
        const url = URL.createObjectURL(blob);
        generatedUrlRef.current = url;
        setGeneratedClipBlob(blob);
        setGeneratedClipUrl(url);
        setStatus("clip-ready");
        setMessage("Preview clip ready. This clip will be uploaded when you save the page.");
        setRemoveExisting(Boolean(persistedUrl));
        onDirty();
      } catch {
        setStatus("error");
        setError("Your preview could not be created. Try a different audio file or selection.");
      }
    }

    function removePreview() {
      clearDecodedSource();
      revokeGeneratedUrl();
      setExternalUrl("");
      setRemoveExisting(Boolean(persistedUrl));
      setSourceType("none");
      setStatus("idle");
      setMessage("Preview removal will be applied when you save the page.");
      setError(null);
      onDirty();
    }

    useImperativeHandle(ref, () => ({
      getSaveIntent: () => ({
        generatedClipBlob,
        externalUrl: sourceType === "external-url" && isSafeExternalUrl(externalUrl.trim())
          ? externalUrl.trim()
          : null,
        existingRemoteUrl: persistedUrl,
        removeExisting,
      }),
      getValidationError: () =>
        sourceType === "external-url" && externalUrl.trim() && !isSafeExternalUrl(externalUrl.trim())
          ? "External preview audio must use a safe HTTPS URL."
          : null,
      loadDetectedPreview: (url) => {
        if (!isSafeExternalUrl(url)) return;
        if (generatedClipBlob || sourceType === "uploaded-file" || sourceType === "external-url" || sourceType === "existing-preview") {
          setMessage("A detected preview is available, but your current audio choice was preserved.");
          return;
        }
        setRemoveExisting(Boolean(persistedUrl));
        onDirty();
        void loadSource({ type: "detected-preview", url });
      },
      markSaved: (remoteUrl) => {
        setPersistedUrl(remoteUrl);
        setRemoveExisting(false);
        revokeGeneratedUrl();
        if (remoteUrl) setSourceType("existing-preview");
        else setSourceType("none");
        setStatus("idle");
        setMessage(remoteUrl ? "Preview saved." : "Preview removed.");
      },
      setUploading: (uploading) => {
        if (uploading) {
          setStatus("uploading");
          setMessage("Uploading preview clip…");
        } else if (generatedClipBlob) {
          setStatus("clip-ready");
        }
      },
    }));

    useEffect(() => {
      if (!generatedClipBlob && !removeExisting && sourceType !== "external-url") return;
      const warn = (event: BeforeUnloadEvent) => event.preventDefault();
      window.addEventListener("beforeunload", warn);
      return () => window.removeEventListener("beforeunload", warn);
    }, [generatedClipBlob, removeExisting, sourceType]);

    useEffect(() => {
      if (generatedClipBlob || removeExisting || sourceUrl || sourceType === "external-url") return;
      setPersistedUrl(existingPreviewUrl);
      setSourceType(existingPreviewUrl ? "existing-preview" : "none");
    }, [existingPreviewUrl, generatedClipBlob, removeExisting, sourceType, sourceUrl]);

    useEffect(() => () => {
      loadSequenceRef.current += 1;
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
      sourceAudioRef.current?.pause();
      if (ownedSourceUrlRef.current) URL.revokeObjectURL(ownedSourceUrlRef.current);
      if (generatedUrlRef.current) URL.revokeObjectURL(generatedUrlRef.current);
    }, []);

    useEffect(() => {
      const move = (event: globalThis.PointerEvent) => {
        const drag = dragRef.current;
        const element = waveformRef.current;
        if (!drag || !element || !duration) return;
        const delta = ((event.clientX - drag.pointerStartX) / element.getBoundingClientRect().width) * duration;
        if (drag.type === "region") {
          setSelection(clampSelection(drag.selection, duration, "region", delta));
        } else {
          setSelection(clampSelection({ ...drag.selection, [drag.type]: drag.selection[drag.type] + delta }, duration, drag.type));
        }
      };
      const end = () => { dragRef.current = null; };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      return () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
      };
    }, [duration]);

    function beginDrag(type: DragState["type"], event: ReactPointerEvent) {
      event.preventDefault();
      dragRef.current = { type, pointerStartX: event.clientX, selection };
    }

    function handleSliderKey(type: "start" | "end", event: KeyboardEvent<HTMLButtonElement>) {
      if (!duration) return;
      const step = event.shiftKey ? 1 : 0.1;
      let nextValue: number | null = null;
      if (event.key === "ArrowLeft") nextValue = selection[type] - step;
      if (event.key === "ArrowRight") nextValue = selection[type] + step;
      if (event.key === "Home") nextValue = type === "start" ? 0 : selection.start + MIN_PREVIEW_DURATION_SECONDS;
      if (event.key === "End") nextValue = type === "start"
        ? selection.end - MIN_PREVIEW_DURATION_SECONDS
        : Math.min(duration, selection.start + MAX_PREVIEW_DURATION_SECONDS);
      if (nextValue === null) return;
      event.preventDefault();
      setSelection(clampSelection({ ...selection, [type]: nextValue }, duration, type));
    }

    function handleRegionKey(event: KeyboardEvent<HTMLButtonElement>) {
      if (!duration || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const width = selection.end - selection.start;
      if (event.key === "Home") setSelection({ start: 0, end: width });
      else if (event.key === "End") setSelection({ start: duration - width, end: duration });
      else setSelection(clampSelection(selection, duration, "region", (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? 1 : 0.1)));
    }

    return (
      <section className="audio-preview-editor" aria-labelledby="audio-preview-heading">
        <div className="audio-preview-editor__heading">
          <div>
            <h3 id="audio-preview-heading">Audio Preview</h3>
            <p>Upload audio you own or are authorized to use. You’ll choose an 8–30 second section before saving.</p>
          </div>
          {(persistedUrl || generatedClipUrl || sourceUrl || removeExisting) && (
            <button type="button" className="audio-preview-editor__remove" onClick={removePreview}>
              <X size={14} aria-hidden="true" /> Remove
            </button>
          )}
        </div>

        {persistedUrl && !removeExisting && sourceType === "existing-preview" && !sourceUrl && (
          <div className="audio-preview-current">
            <span>Current preview</span>
            <audio controls preload="metadata" src={persistedUrl}>Your browser does not support audio playback.</audio>
            <button type="button" onClick={() => void loadSource({ type: "existing-preview", url: persistedUrl })}>
              Edit this saved preview
            </button>
            <p>To choose another part of the full song, upload the original source again.</p>
          </div>
        )}

        <div className="audio-source-actions">
          <Button type="button" variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload size={16} aria-hidden="true" /> Upload song or preview audio
          </Button>
          <input
            ref={fileInputRef}
            className="sr-only"
            type="file"
            aria-label="Upload song or preview audio"
            accept=".mp3,.wav,.m4a,.aac,.ogg,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg"
            onChange={(event) => selectFile(event.target.files?.[0])}
          />
          <button type="button" className="audio-preview-external-toggle" onClick={() => setShowExternalUrl((value) => !value)}>
            Use an external preview URL instead
          </button>
        </div>

        {showExternalUrl && (
          <label className="audio-preview-external" htmlFor="audio-preview-external-url">
            External preview URL
            <input
              id="audio-preview-external-url"
              type="url"
              inputMode="url"
              placeholder="https://…/preview.mp3"
              value={externalUrl}
              onChange={(event) => {
                setExternalUrl(event.target.value);
                setSourceType("external-url");
                setRemoveExisting(Boolean(persistedUrl));
                setError(null);
                onDirty();
              }}
            />
            <span>Use only a short clip you own or are authorized to publish.</span>
          </label>
        )}

        {status === "loading-source" && <div className="audio-preview-loading">Reading audio…</div>}

        {duration && peaks.length > 0 && (
          <>
            <div ref={waveformRef} className="audio-waveform" style={{ "--waveform-accent": waveformAccent } as CSSProperties}>
              <svg viewBox={`0 0 ${peaks.length} 100`} preserveAspectRatio="none" aria-hidden="true">
                <g className="audio-waveform__base">
                  {peaks.map((peak, index) => <rect key={index} x={index + 0.15} y={50 - peak * 42} width="0.7" height={peak * 84} rx="0.35" />)}
                </g>
                <g className="audio-waveform__selected" style={selectedClipStyle}>
                  {peaks.map((peak, index) => <rect key={index} x={index + 0.15} y={50 - peak * 43} width="0.7" height={peak * 86} rx="0.35" />)}
                </g>
              </svg>
              <div className="audio-waveform__selection" style={{ left: `${startPercent}%`, width: `${endPercent - startPercent}%` }}>
                <button
                  type="button"
                  className="audio-waveform__region"
                  aria-label="Move preview selection"
                  onPointerDown={(event) => beginDrag("region", event)}
                  onKeyDown={handleRegionKey}
                />
              </div>
              <button
                type="button"
                role="slider"
                aria-label="Preview start time"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, selection.end - MIN_PREVIEW_DURATION_SECONDS)}
                aria-valuenow={selection.start}
                aria-valuetext={`${selection.start.toFixed(1)} seconds`}
                className="audio-waveform__handle audio-waveform__handle--start"
                style={{ left: `${startPercent}%` }}
                onPointerDown={(event) => beginDrag("start", event)}
                onKeyDown={(event) => handleSliderKey("start", event)}
              />
              <button
                type="button"
                role="slider"
                aria-label="Preview end time"
                aria-valuemin={selection.start + MIN_PREVIEW_DURATION_SECONDS}
                aria-valuemax={Math.min(duration, selection.start + MAX_PREVIEW_DURATION_SECONDS)}
                aria-valuenow={selection.end}
                aria-valuetext={`${selection.end.toFixed(1)} seconds`}
                className="audio-waveform__handle audio-waveform__handle--end"
                style={{ left: `${endPercent}%` }}
                onPointerDown={(event) => beginDrag("end", event)}
                onKeyDown={(event) => handleSliderKey("end", event)}
              />
              <div className="audio-waveform__playhead" style={{ left: `${duration ? (playhead / duration) * 100 : 0}%` }} />
            </div>

            <div className="audio-selection-time" aria-live="polite">
              <span>{formatAudioTime(selection.start)} – {formatAudioTime(selection.end)}</span>
              <strong>{selectedDuration.toFixed(1)} sec</strong>
            </div>

            <div className="audio-preview-controls">
              <button type="button" onClick={() => void play("full")} aria-label={playingMode === "full" ? "Pause full source" : "Play full source"}>
                {playingMode === "full" ? <Pause size={15} /> : <Play size={15} />} Full source
              </button>
              <button type="button" onClick={() => void play("selection")} aria-label={playingMode === "selection" ? "Pause selected preview" : "Play selected preview"}>
                {playingMode === "selection" ? <Pause size={15} /> : <Play size={15} />} Preview Selection
              </button>
              <button type="button" onClick={() => stopSourcePlayback(true)} aria-label="Return playhead to selection start">
                <RotateCcw size={15} /> Reset
              </button>
            </div>

            <Button type="button" onClick={createClip} loading={status === "generating"} disabled={!isValidPreviewSelection(selection)} className="audio-preview-create">
              <Scissors size={16} aria-hidden="true" /> Create Preview Clip
            </Button>
          </>
        )}

        {generatedClipUrl && (
          <div className="generated-clip-preview">
            <strong>Generated preview</strong>
            <audio controls preload="metadata" src={generatedClipUrl}>Your browser does not support audio playback.</audio>
            <button type="button" onClick={() => { revokeGeneratedUrl(); setStatus("ready"); setMessage("Adjust the selection and create another clip."); }}>
              Replace selection
            </button>
          </div>
        )}

        {message && <p role="status" aria-live="polite" className="audio-preview-message">{message}</p>}
        {error && <p role="alert" className="audio-preview-error">{error}</p>}
      </section>
    );
  },
);
