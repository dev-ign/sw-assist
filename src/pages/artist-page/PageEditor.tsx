import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  Camera,
  Plus,
  Eye,
  EyeOff,
  Trash2,
  GripVertical,
  Link2,
  Instagram,
  Twitter,
  Facebook,
  Youtube,
  HelpCircle,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../hooks/useAuth";
import { useColorExtractor } from "../../hooks/useColorExtractor";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import {
  PLATFORM_LABELS,
  PLATFORM_PRESETS,
  RELEASE_TYPES,
} from "../../lib/constants";
import { slugToTitle } from "../../lib/utils";
import {
  getArtistPagePath,
  getArtistPageUrl,
  normalizePublicHandle,
  validatePublicHandle,
} from "../../lib/publicUrls";
import { PUBLIC_APP_ORIGIN } from "../../config/app";
import type { PageSettings, ReleaseType } from "../../types/database";
import type { AudioPreviewEditorHandle } from "../../lib/audio/audioPreview.types";
import {
  createPreviewStoragePath,
  getOwnedPreviewPath,
  removePreviewClip,
  uploadPreviewClip,
} from "../../lib/audio/previewStorage";
import {
  PreviewAudioSaveError,
  savePreviewAudio,
} from "../../lib/audio/savePreviewAudio";
import { isSafeExternalUrl, isSocialLink } from "../public/releasePage.utils";
import {
  mapOdesliResponseToReleaseMetadata,
  shouldApplyDetectedValue,
  type DetectedReleaseMetadata,
  type FieldSource,
} from "./songDetection";

const AudioPreviewEditor = lazy(() =>
  import("./audio-preview/AudioPreviewEditor").then((module) => ({
    default: module.AudioPreviewEditor,
  })),
);

// ─── Types ────────────────────────────────────────────────────────────────────

interface LinkRow {
  id?: string;
  platform: string;
  label: string;
  url: string;
  is_visible: boolean;
  display_order: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[10px] font-semibold tracking-[0.2em] uppercase text-text-muted mb-4">
      {children}
    </h2>
  );
}

function Divider() {
  return <div className="h-px bg-border-subtle my-8" />;
}

function platformLabel(platform: string, customLabel?: string): string {
  if (customLabel && customLabel !== platform) return customLabel;
  return PLATFORM_LABELS[platform] ?? platform;
}

function detectPlatformFromUrl(url: string): string | null {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    if (hostname.includes("instagram.com")) return "instagram";
    if (hostname.includes("tiktok.com")) return "tiktok";
    if (hostname.includes("twitter.com") || hostname.includes("x.com"))
      return "twitter";
    if (hostname.includes("facebook.com") || hostname.includes("fb.com"))
      return "facebook";
    if (hostname.includes("youtube.com") || hostname.includes("youtu.be"))
      return "youtube";
    if (hostname.includes("spotify.com")) return "spotify";
    if (hostname.includes("music.apple.com")) return "apple_music";
    if (hostname.includes("soundcloud.com")) return "soundcloud";
  } catch {
    // invalid URL — ignore
  }
  return null;
}

function TikTokIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34v-7a8.16 8.16 0 0 0 4.84 1.56V6.42a4.85 4.85 0 0 1-1.07-.73z" />
    </svg>
  );
}

function PlatformIcon({ platform }: { platform: string }) {
  switch (platform) {
    case "instagram":
      return <Instagram size={14} />;
    case "tiktok":
      return <TikTokIcon size={14} />;
    case "twitter":
      return <Twitter size={14} />;
    case "facebook":
      return <Facebook size={14} />;
    case "youtube":
    case "youtube_music":
      return <Youtube size={14} />;
    default:
      return <Link2 size={14} />;
  }
}

// ─── Main component ───────────────────────────────────────────────────────────

export function PageEditor() {
  const { user, profile, refreshProfile } = useAuth();
  const bannerRef = useRef<HTMLInputElement>(null);
  const audioPreviewRef = useRef<AudioPreviewEditorHandle>(null);
  const initializedProfileId = useRef<string | null>(null);
  const lastDetectedEntityId = useRef<string | null>(null);
  const fieldSources = useRef<Record<
    "releaseTitle" | "releaseType" | "releaseDate" | "coverArtUrl",
    FieldSource
  >>({
    releaseTitle: "initial",
    releaseType: "initial",
    releaseDate: "initial",
    coverArtUrl: "initial",
  });

  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [coverArtLoading, setCoverArtLoading] = useState(false);

  const [links, setLinks] = useState<LinkRow[]>([]);
  const [linksLoading, setLinksLoading] = useState(true);
  const [handle, setHandle] = useState("");
  const [handleError, setHandleError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [releaseTitle, setReleaseTitle] = useState("");
  const [releaseType, setReleaseType] = useState<ReleaseType | "">("");
  const [releaseDate, setReleaseDate] = useState("");
  const [isLatestRelease, setIsLatestRelease] = useState(false);
  const [releaseError, setReleaseError] = useState("");

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const { colors: editorColors } = useColorExtractor(bannerUrl);
  const markAudioDirty = useCallback(() => setSaved(false), []);

  // Funnel settings
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [openPopover, setOpenPopover] = useState<"funnel" | "auto" | null>(
    null,
  );

  useEffect(() => {
    if (!openPopover) return;
    const handler = () => setOpenPopover(null);
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [openPopover]);

  // Odesli smart detector
  const [detectUrl, setDetectUrl] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [detectedRelease, setDetectedRelease] = useState<DetectedReleaseMetadata | null>(null);
  const [detectionStatus, setDetectionStatus] = useState<{
    tone: "success" | "partial" | "error";
    title: string;
    message: string;
  } | null>(null);

  // ── Load existing data ─────────────────────────────────────────────────────

  useEffect(() => {
    if (!user) return;
    if (initializedProfileId.current === user.id) return;
    initializedProfileId.current = user.id;
    setBannerUrl(profile?.banner_photo_url ?? null);
    setPageSettings((profile?.page_settings as PageSettings) ?? {});
    setHandle(profile?.handle ?? "");
    setReleaseTitle(profile?.release_title ?? "");
    setReleaseType(profile?.release_type ?? "");
    setReleaseDate(profile?.release_date ?? "");
    setIsLatestRelease(profile?.is_latest_release ?? false);
  }, [user, profile]);

  useEffect(() => {
    if (!user) return;
    setLinksLoading(true);
    supabase
      .from("links")
      .select("*")
      .eq("profile_id", user.id)
      .order("display_order")
      .then(({ data }) => {
        setLinks(
          (data ?? []).map((l, i) => ({
            id: l.id,
            platform: l.platform,
            label: l.label,
            url: l.url,
            is_visible: l.is_visible,
            display_order: i,
          })),
        );
        setLinksLoading(false);
      });
  }, [user]);

  // ── Banner upload ──────────────────────────────────────────────────────────

  async function handleBannerUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setBannerUploading(true);
    fieldSources.current.coverArtUrl = "manual";
    const ext = file.name.split(".").pop();
    const path = `${user.id}/banner.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("profile-assets")
      .upload(path, file, { upsert: true });

    if (uploadError) {
      setBannerUploading(false);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("profile-assets")
      .getPublicUrl(path);
    const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

    await supabase
      .from("profiles")
      .update({ banner_photo_url: publicUrl })
      .eq("id", user.id);

    setBannerUrl(publicUrl);
    await refreshProfile();
    setBannerUploading(false);
  }

  // ── Set cover art from a remote URL (used after Odesli detection) ──────────

  async function setCoverArtFromUrl(thumbnailUrl: string) {
    if (!user) return;
    setCoverArtLoading(true);

    try {
      // Apple Music URLs support a size param — try to get a larger version
      const highResUrl = thumbnailUrl.replace(/\b\d+x\d+bb\b/, "600x600bb");

      const response = await fetch(highResUrl);
      if (!response.ok) throw new Error("fetch failed");

      const blob = await response.blob();
      const ext = blob.type.includes("png") ? "png" : "jpg";
      const path = `${user.id}/banner.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("profile-assets")
        .upload(path, blob, { upsert: true, contentType: blob.type });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from("profile-assets")
        .getPublicUrl(path);
      const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

      await supabase
        .from("profiles")
        .update({ banner_photo_url: publicUrl })
        .eq("id", user.id);

      setBannerUrl(publicUrl);
      fieldSources.current.coverArtUrl = "detected";
      await refreshProfile();
    } catch {
      // Silently fall back — user can still upload manually
    } finally {
      setCoverArtLoading(false);
    }
  }

  // ── Odesli link detection ──────────────────────────────────────────────────

  async function handleDetect() {
    if (!detectUrl.trim()) return;
    setDetecting(true);
    setDetectionStatus(null);

    try {
      if (!isSafeExternalUrl(detectUrl.trim())) {
        throw new Error("Use a valid HTTPS Spotify or Apple Music URL.");
      }
      const res = await fetch(
        `https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(detectUrl.trim())}&userCountry=US`,
      );
      if (!res.ok)
        throw new Error("Could not find this link. Try a direct track URL.");
      const metadata = mapOdesliResponseToReleaseMetadata(await res.json());
      if (!metadata.title && metadata.links.length === 0) {
        throw new Error("We couldn’t detect this release. Check the URL and try again.");
      }

      const titleChanged = Boolean(
        metadata.title && releaseTitle.trim() &&
        metadata.title.toLowerCase() !== releaseTitle.trim().toLowerCase(),
      );
      const entityChanged = Boolean(
        lastDetectedEntityId.current && metadata.entityId &&
        lastDetectedEntityId.current !== metadata.entityId,
      );
      const replaceExistingRelease = (titleChanged || entityChanged) && links.some(
        (link) => !isSocialLink(link),
      );

      if (replaceExistingRelease && !window.confirm(
        "This looks like a different release. Replace the current streaming links while keeping social links?",
      )) {
        setDetectedRelease(metadata);
        setDetectionStatus({
          tone: "partial",
          title: "Release detected",
          message: "No editor fields or links were replaced.",
        });
        return;
      }

      if (metadata.title && shouldApplyDetectedValue(releaseTitle, fieldSources.current.releaseTitle)) {
        setReleaseTitle(metadata.title);
        fieldSources.current.releaseTitle = "detected";
      }
      if (metadata.releaseType && shouldApplyDetectedValue(releaseType, fieldSources.current.releaseType)) {
        setReleaseType(metadata.releaseType);
        fieldSources.current.releaseType = "detected";
      }
      if (metadata.releaseDate && shouldApplyDetectedValue(releaseDate, fieldSources.current.releaseDate)) {
        setReleaseDate(metadata.releaseDate);
        fieldSources.current.releaseDate = "detected";
      }
      if (metadata.previewAudioUrl) {
        audioPreviewRef.current?.loadDetectedPreview(metadata.previewAudioUrl);
      }

      const existingByKey = new Map(
        links.map((link) => [`${link.platform}:${link.label.toLowerCase()}`, link]),
      );
      const detectedLinks: LinkRow[] = metadata.links.map((link, index) => {
        const existing = existingByKey.get(`${link.platform}:${link.label.toLowerCase()}`);
        return existing ?? {
          platform: link.platform,
          label: link.label,
          url: link.url,
          is_visible: true,
          display_order: index,
        };
      });
      const nextLinks = replaceExistingRelease
        ? [...links.filter(isSocialLink), ...detectedLinks]
        : [
            ...links,
            ...detectedLinks.filter((detected) =>
              !links.some((link) =>
                link.platform === detected.platform &&
                link.label.toLowerCase() === detected.label.toLowerCase(),
              ),
            ),
          ];
      setLinks(nextLinks.map((link, index) => ({ ...link, display_order: index })));

      if (
        metadata.artworkUrl &&
        (!bannerUrl || fieldSources.current.coverArtUrl === "detected")
      ) {
        await setCoverArtFromUrl(metadata.artworkUrl);
      }

      lastDetectedEntityId.current = metadata.entityId;
      setDetectedRelease(metadata);
      setSaved(false);
      const unavailable = [
        !metadata.releaseDate && "release date",
        !metadata.previewAudioUrl && "playable audio preview",
      ].filter(Boolean).join(" and ");
      setDetectionStatus({
        tone: unavailable ? "partial" : "success",
        title: "Release detected",
        message: `${metadata.title ?? "Release"} · ${metadata.links.length} platform link${metadata.links.length === 1 ? "" : "s"} found.${unavailable ? ` This provider did not return a ${unavailable}.` : ""}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "We couldn’t detect this release. Check the URL and try again.";
      setDetectionStatus({ tone: "error", title: "Detection failed", message });
    } finally {
      setDetecting(false);
    }
  }

  // ── Link management ────────────────────────────────────────────────────────

  function toggleVisibility(index: number) {
    setLinks((prev) =>
      prev.map((l, i) =>
        i === index ? { ...l, is_visible: !l.is_visible } : l,
      ),
    );
    setSaved(false);
  }

  function removeLink(index: number) {
    setLinks((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((l, i) => ({ ...l, display_order: i })),
    );
    setSaved(false);
  }

  function addCustomLink() {
    const preset = PLATFORM_PRESETS.find(
      (p) => !links.some((l) => l.platform === p.platform),
    );
    setLinks((prev) => [
      ...prev,
      {
        platform: preset?.platform ?? "custom",
        label: preset?.label ?? "Custom Link",
        url: "",
        is_visible: true,
        display_order: prev.length,
      },
    ]);
    setSaved(false);
  }

  function updateLink(
    index: number,
    field: keyof LinkRow,
    value: string | boolean,
  ) {
    setLinks((prev) =>
      prev.map((l, i) => {
        if (i !== index) return l;
        const updated = { ...l, [field]: value };
        // Auto-detect platform when the URL field changes
        if (field === "url" && typeof value === "string") {
          const detected = detectPlatformFromUrl(value);
          if (detected) {
            updated.platform = detected;
            updated.label = PLATFORM_LABELS[detected] ?? detected;
          }
        }
        return updated;
      }),
    );
    setSaved(false);
  }

  // ── Save ──────────────────────────────────────────────────────────────────

  async function handleSave() {
    if (!user) return;
    setSaving(true);
    setHandleError("");
    setSaveError("");
    setReleaseError("");

    if (!releaseTitle.trim()) {
      setReleaseError("Release title is required.");
      setSaving(false);
      return;
    }
    if (releaseTitle.trim().length > 160) {
      setReleaseError("Release title must be 160 characters or fewer.");
      setSaving(false);
      return;
    }
    const audioValidationError = audioPreviewRef.current?.getValidationError();
    if (audioValidationError) {
      setReleaseError(audioValidationError);
      setSaving(false);
      return;
    }
    const unsafeLink = links.find((link) => link.url.trim() && !isSafeExternalUrl(link.url.trim()));
    if (unsafeLink) {
      setSaveError(`${platformLabel(unsafeLink.platform, unsafeLink.label)} must use a safe HTTPS URL.`);
      setSaving(false);
      return;
    }

    const normalizedHandle = normalizePublicHandle(handle);
    setHandle(normalizedHandle);
    const validation = validatePublicHandle(normalizedHandle);
    if (!validation.valid) {
      setHandleError(validation.message);
      setSaving(false);
      return;
    }

    if (validation.handle !== profile?.handle) {
      const { data: existing, error: availabilityError } = await supabase
        .from("profiles")
        .select("id")
        .eq("handle", validation.handle)
        .neq("id", user.id)
        .maybeSingle();

      if (availabilityError) {
        console.error("Failed to check public handle availability", availabilityError);
        setHandleError("We couldn’t check that public URL. Please try again.");
        setSaving(false);
        return;
      }
      if (existing) {
        setHandleError("That public URL is already taken. Choose another handle.");
        setSaving(false);
        return;
      }

      const { error: claimError } = await supabase.rpc("claim_profile_handle", {
        requested_handle: validation.handle,
        allow_suffix: false,
      });
      if (claimError) {
        if (claimError.code === "23505") {
          setHandleError("That public URL is already taken. Choose another handle.");
        } else if (claimError.code === "22023") {
          setHandleError("That public handle is invalid or reserved.");
        } else {
          console.error("Failed to update public handle", claimError);
          setHandleError("We couldn’t update your public URL. Please try again.");
        }
        setSaving(false);
        return;
      }
    }

    const audioIntent = audioPreviewRef.current?.getSaveIntent();
    if (audioIntent?.generatedClipBlob) audioPreviewRef.current?.setUploading(true);
    let nextPreviewUrl: string | null;
    try {
      nextPreviewUrl = await savePreviewAudio({
        intent: audioIntent,
        fallbackRemoteUrl: profile?.preview_audio_url ?? null,
        userId: user.id,
        profileId: user.id,
        createPath: createPreviewStoragePath,
        upload: uploadPreviewClip,
        remove: removePreviewClip,
        updateProfile: async (previewUrl) => {
          const { error } = await supabase
            .from("profiles")
            .update({
              page_settings: pageSettings,
              release_title: releaseTitle.trim() || null,
              release_type: releaseType || null,
              release_date: releaseDate || null,
              is_latest_release: isLatestRelease,
              preview_audio_url: previewUrl,
            })
            .eq("id", user.id);
          if (error) throw error;
        },
      });
    } catch (saveAudioError) {
      console.error("Failed to persist page audio preview", saveAudioError);
      audioPreviewRef.current?.setUploading(false);
      setSaveError(
        saveAudioError instanceof PreviewAudioSaveError && saveAudioError.stage === "upload"
          ? "Your preview was created locally but could not be uploaded. Nothing was changed. Try saving again."
          : audioIntent?.generatedClipBlob
            ? "We couldn’t save your page settings. The new preview was not kept. Please try again."
            : "We couldn’t save your page settings. Please try again.",
      );
      setSaving(false);
      return;
    }

    // Delete + re-insert (established pattern in this codebase)
    const { error: deleteError } = await supabase
      .from("links")
      .delete()
      .eq("profile_id", user.id);
    if (deleteError) {
      console.error("Failed to replace public links", deleteError);
      audioPreviewRef.current?.setUploading(false);
      setSaveError("We couldn’t save your links. Please try again.");
      setSaving(false);
      return;
    }

    const toInsert = links
      .filter((l) => l.url.trim())
      .map((l, i) => ({
        profile_id: user.id,
        platform: l.platform,
        label: l.label,
        url: l.url.trim(),
        is_visible: l.is_visible,
        display_order: i,
      }));

    if (toInsert.length > 0) {
      const { error: insertError } = await supabase.from("links").insert(toInsert);
      if (insertError) {
        console.error("Failed to insert public links", insertError);
        audioPreviewRef.current?.setUploading(false);
        setSaveError("We couldn’t save your links. Please try again.");
        setSaving(false);
        return;
      }
    }

    await refreshProfile();
    const previousPreviewPath = getOwnedPreviewPath(audioIntent?.existingRemoteUrl ?? null, user.id);
    const shouldDeletePrevious = previousPreviewPath &&
      (audioIntent?.removeExisting || nextPreviewUrl !== audioIntent?.existingRemoteUrl);
    if (shouldDeletePrevious) {
      try {
        await removePreviewClip(previousPreviewPath);
      } catch (cleanupError) {
        console.error("Failed to remove replaced preview clip", cleanupError);
      }
    }
    audioPreviewRef.current?.markSaved(nextPreviewUrl);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-black">
      {/* Sticky header */}
      <div className="sticky top-0 z-10 bg-black/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text-primary truncate leading-tight">
            {handle ? slugToTitle(handle) : "Your Page"}
          </p>
          <p className="text-[11px] text-text-muted leading-tight">
            Page Editor
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {profile?.handle && validatePublicHandle(profile.handle).valid && (
            <a
              href={getArtistPagePath({ handle: profile.handle })}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs text-text-muted hover:text-text-primary transition-colors"
            >
              Preview <ExternalLink size={11} />
            </a>
          )}
          <Button
            size="sm"
            onClick={handleSave}
            loading={saving}
            disabled={saving}
          >
            {saved ? "Saved" : "Save"}
          </Button>
        </div>
      </div>

      {saveError && (
        <div role="alert" className="mx-5 mt-4 rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
          {saveError}
        </div>
      )}

      <div className="px-5 pt-5 pb-8 flex flex-col gap-0">
        {/* ── Song Detection ── */}
        <section aria-labelledby="song-detection-heading">
          <h2 id="song-detection-heading" className="text-[10px] font-semibold tracking-[0.2em] uppercase text-text-muted mb-4">
            Song Detection
          </h2>
          <p className="text-xs text-text-muted mb-4 -mt-2">
            Paste a Spotify or Apple Music link to find the title, artwork, and supported platform links.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 w-full">
            <Input
              aria-label="Spotify or Apple Music URL"
              placeholder="https://open.spotify.com/track/…"
              value={detectUrl}
              onChange={(event) => {
                setDetectUrl(event.target.value);
                setDetectionStatus(null);
              }}
              onKeyDown={(event) => event.key === "Enter" && !detecting && handleDetect()}
              className="w-full text-sm"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={handleDetect}
              loading={detecting}
              disabled={!detectUrl.trim() || detecting}
              className="min-h-12 w-full sm:w-auto sm:min-w-32"
            >
              {detecting ? "Detecting…" : "Detect Song"}
            </Button>
          </div>

          {detectionStatus && (
            <div
              role="status"
              aria-live="polite"
              className={[
                "mt-4 rounded-xl border px-4 py-3",
                detectionStatus.tone === "error"
                  ? "border-error/30 bg-error/10"
                  : detectionStatus.tone === "success"
                    ? "border-success/30 bg-success/10"
                    : "border-warning/30 bg-warning/10",
              ].join(" ")}
            >
              <p className="text-sm font-semibold text-text-primary">{detectionStatus.title}</p>
              <p className="mt-1 text-xs text-text-secondary">{detectionStatus.message}</p>
              {detectedRelease?.artworkUrl && (
                <button
                  type="button"
                  onClick={() => setCoverArtFromUrl(detectedRelease.artworkUrl!)}
                  disabled={coverArtLoading}
                  className="mt-2 text-xs font-medium text-accent disabled:opacity-50"
                >
                  {coverArtLoading ? "Setting artwork…" : "Use detected artwork"}
                </button>
              )}
            </div>
          )}
        </section>

        <Divider />

        {/* ── Cover Art ── */}
        <SectionLabel>Cover Art</SectionLabel>

        <div
          className="relative w-full aspect-square max-w-xs mx-auto rounded-2xl overflow-hidden bg-surface-raised border border-border cursor-pointer group"
          onClick={() => bannerRef.current?.click()}
        >
          {bannerUrl ? (
            <img
              src={bannerUrl}
              alt="Cover art"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2">
              <Camera size={28} className="text-text-muted" />
              <p className="text-xs text-text-muted">Upload cover art</p>
            </div>
          )}

          {/* Hover overlay */}
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            {bannerUploading ? (
              <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <div className="flex items-center gap-1.5 text-white text-sm font-medium">
                <Camera size={16} />
                {bannerUrl ? "Change" : "Upload"}
              </div>
            )}
          </div>
        </div>

        <input
          ref={bannerRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleBannerUpload}
        />

        <p className="text-xs text-text-muted text-center mt-3">
          Colors from your cover art are used as the gradient on your public
          page.
        </p>

        <Divider />

        {/* ── Release Details ── */}
        <SectionLabel>Release Details</SectionLabel>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              label="Release title"
              required
              maxLength={160}
              value={releaseTitle}
              onChange={(event) => {
                setReleaseTitle(event.target.value);
                fieldSources.current.releaseTitle = "manual";
                setReleaseError("");
                setSaved(false);
              }}
              placeholder="Fria"
              error={releaseError.includes("title") ? releaseError : undefined}
            />
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-text-secondary">
            Release type
            <select
              value={releaseType}
              onChange={(event) => {
                setReleaseType(event.target.value as ReleaseType | "");
                fieldSources.current.releaseType = "manual";
                setSaved(false);
              }}
              className="h-12 w-full rounded-xl bg-surface-raised border border-border px-4 text-text-primary outline-none focus:border-accent"
            >
              <option value="">Not specified</option>
              {RELEASE_TYPES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <Input
            label="Release date"
            type="date"
            value={releaseDate}
            onChange={(event) => {
              setReleaseDate(event.target.value);
              fieldSources.current.releaseDate = "manual";
              setSaved(false);
            }}
          />
          <button
            type="button"
            role="switch"
            aria-checked={isLatestRelease}
            onClick={() => {
              setIsLatestRelease((value) => !value);
              setSaved(false);
            }}
            className="sm:col-span-2 flex items-center justify-between px-3 py-3 rounded-xl bg-surface-raised text-sm"
          >
            <span className="text-text-secondary">Mark as latest release</span>
            <span className={["w-9 h-5 rounded-full transition-colors relative shrink-0", isLatestRelease ? "bg-accent" : "bg-border"].join(" ")}>
              <span className={["absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform", isLatestRelease ? "translate-x-4" : ""].join(" ")} />
            </span>
          </button>
        </div>

        <Suspense fallback={<div className="mt-6 rounded-xl bg-surface-raised p-5 text-sm text-text-muted">Loading audio preview editor…</div>}>
          <AudioPreviewEditor
            ref={audioPreviewRef}
            existingPreviewUrl={profile?.preview_audio_url ?? null}
            waveformAccent={editorColors.waveformAccent}
            onDirty={markAudioDirty}
          />
        </Suspense>

        <Divider />

        {/* ── Page URL ── */}
        <SectionLabel>Page URL</SectionLabel>
        <div className="flex items-center rounded-xl border border-border bg-surface overflow-hidden">
          <span className="px-3 py-3 text-xs text-text-muted border-r border-border whitespace-nowrap select-none">
            {PUBLIC_APP_ORIGIN.replace(/^https?:\/\//, "")}/
          </span>
          <input
            value={handle}
            onChange={(e) => {
              setHandle(normalizePublicHandle(e.target.value));
              setHandleError("");
              setSaveError("");
              setSaved(false);
            }}
            placeholder="your-handle"
            className="flex-1 bg-transparent px-3 py-3 text-sm text-text-primary outline-none"
          />
        </div>
        {handleError && <p className="text-xs text-error mt-1.5">{handleError}</p>}
        {handle && !handleError && validatePublicHandle(handle).valid && (
          <p className="text-xs text-text-muted mt-1.5">
            {getArtistPageUrl({ handle }, { origin: PUBLIC_APP_ORIGIN })}
          </p>
        )}
        <p className="text-xs text-text-muted mt-1.5">
          This is your permanent public artist link. Changing your artist name will not change this URL.
        </p>
        <Divider />

        {/* ── Page Layout ── */}
        <SectionLabel>Page Layout</SectionLabel>
        <div className="flex items-center gap-2 mb-4">
          <div className="flex flex-1 rounded-xl border border-border bg-surface overflow-hidden">
            {(["classic", "funnel"] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => {
                  setPageSettings((prev) => ({ ...prev, layout_mode: mode }));
                  setSaved(false);
                }}
                className={[
                  "flex-1 py-2.5 text-xs font-semibold capitalize transition-colors",
                  (pageSettings.layout_mode ?? "classic") === mode
                    ? "bg-accent text-white"
                    : "text-text-secondary hover:text-text-primary",
                ].join(" ")}
              >
                {mode === "funnel" ? (
                  <span className="flex flex-col items-center gap-0.5">
                    <span>Funnel</span>
                    <span
                      className={[
                        "text-[9px] font-medium tracking-wider uppercase",
                        (pageSettings.layout_mode ?? "classic") === "funnel"
                          ? "opacity-70"
                          : "opacity-40",
                      ].join(" ")}
                    >
                      Recommended
                    </span>
                  </span>
                ) : (
                  mode
                )}
              </button>
            ))}
          </div>
          <div className="relative" onMouseDown={(e) => e.stopPropagation()}>
            <button
              onClick={() =>
                setOpenPopover(openPopover === "funnel" ? null : "funnel")
              }
              className="w-6 h-6 flex items-center justify-center text-text-muted hover:text-text-secondary transition-colors"
            >
              <HelpCircle size={14} />
            </button>
            {openPopover === "funnel" && (
              <div className="absolute right-0 top-7 w-60 z-50 rounded-xl border border-white/10 bg-surface-raised/80 backdrop-blur-xl p-3 text-[11px] text-text-secondary leading-relaxed shadow-xl">
                <strong className="text-text-primary block mb-1">
                  Funnel layout
                </strong>
                Guides visitors toward one primary streaming platform with a
                large branded CTA. Secondary platforms collapse into compact
                pills below it, reducing decision paralysis and improving
                click-through.
              </div>
            )}
          </div>
        </div>

        <Divider />
        <SectionLabel>Layout Options</SectionLabel>

        {(pageSettings.layout_mode ?? "classic") === "funnel" && (
          <div className="flex flex-col gap-5 mb-2">
            {/* Primary link selector */}
            <div>
              <p className="text-xs text-text-secondary mb-2">Primary Link</p>
              <div className="flex flex-col gap-1.5">
                <button
                  onClick={() => {
                    setPageSettings((prev) => ({
                      ...prev,
                      primary_link_platform: null,
                    }));
                    setSaved(false);
                  }}
                  className={[
                    "flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors",
                    !pageSettings.primary_link_platform
                      ? "bg-accent/15 text-accent border border-accent/30"
                      : "text-text-secondary hover:text-text-primary",
                  ].join(" ")}
                >
                  <span>Auto (recommended)</span>
                  <span
                    role="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenPopover(openPopover === "auto" ? null : "auto");
                    }}
                    className="ml-auto text-text-muted hover:text-text-secondary transition-colors"
                  >
                    <HelpCircle size={12} />
                  </span>
                </button>
                {openPopover === "auto" && (
                  <div className="rounded-xl border border-white/10 bg-surface-raised/80 backdrop-blur-xl p-3 text-[11px] text-text-secondary leading-relaxed shadow-xl">
                    <strong className="text-text-primary block mb-1">
                      Auto selection
                    </strong>
                    Picks the hero platform for each visitor individually. If a
                    visitor has previously tapped a streaming link, that
                    platform becomes their hero CTA on the next visit. New
                    visitors see whichever platform is listed first.
                  </div>
                )}
                {links
                  .filter(
                    (l) => l.is_visible && !isSocialLink(l),
                  )
                  .map((l) => (
                    <button
                      key={l.platform}
                      onClick={() => {
                        setPageSettings((prev) => ({
                          ...prev,
                          primary_link_platform: l.platform,
                        }));
                        setSaved(false);
                      }}
                      className={[
                        "flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors",
                        pageSettings.primary_link_platform === l.platform
                          ? "bg-accent/15 text-accent border border-accent/30"
                          : "text-text-secondary hover:text-text-primary",
                      ].join(" ")}
                    >
                      <PlatformIcon platform={l.platform} />
                      {platformLabel(l.platform, l.label)}
                    </button>
                  ))}
              </div>
            </div>

            {/* Hero label */}
            <div>
              <p className="text-xs text-text-secondary mb-2">
                Hero Text (optional)
              </p>
              <input
                value={pageSettings.hero_label ?? ""}
                onChange={(e) => {
                  setPageSettings((prev) => ({
                    ...prev,
                    hero_label: e.target.value || null,
                  }));
                  setSaved(false);
                }}
                placeholder="Listen now"
                className="w-full bg-surface-raised rounded-lg px-3 py-2.5 text-xs text-text-primary outline-none border border-transparent focus:border-accent transition-all"
              />
              <p className="text-[10px] text-text-muted mt-1">
                Leave blank for default
              </p>
            </div>

            {/* Collapse toggle */}
            <button
              onClick={() => {
                setPageSettings((prev) => ({
                  ...prev,
                  secondary_display:
                    (prev.secondary_display ?? "expanded") === "expanded"
                      ? "collapsed"
                      : "expanded",
                }));
                setSaved(false);
              }}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-surface-raised text-xs"
            >
              <span className="text-text-secondary">
                Collapse other platforms
              </span>
              <span
                className={[
                  "w-9 h-5 rounded-full transition-colors relative shrink-0",
                  (pageSettings.secondary_display ?? "expanded") === "collapsed"
                    ? "bg-accent"
                    : "bg-border",
                ].join(" ")}
              >
                <span
                  className={[
                    "absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform",
                    (pageSettings.secondary_display ?? "expanded") ===
                    "collapsed"
                      ? "translate-x-4"
                      : "",
                  ].join(" ")}
                />
              </span>
            </button>

          </div>
        )}

        <button
          type="button"
          role="switch"
          aria-checked={pageSettings.show_return_message ?? true}
          onClick={() => {
            setPageSettings((prev) => ({
              ...prev,
              show_return_message: !(prev.show_return_message ?? true),
            }));
            setSaved(false);
          }}
          className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-surface-raised text-xs"
        >
          <span className="text-text-secondary">Show return visitor message</span>
          <span className={[
            "w-9 h-5 rounded-full transition-colors relative shrink-0",
            (pageSettings.show_return_message ?? true) ? "bg-accent" : "bg-border",
          ].join(" ")}>
            <span className={[
              "absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform",
              (pageSettings.show_return_message ?? true) ? "translate-x-4" : "",
            ].join(" ")} />
          </span>
        </button>

        <Divider />

        {/* ── Links ── */}
        <div className="flex items-center justify-between mb-4">
          <SectionLabel>Links</SectionLabel>
          <button
            onClick={addCustomLink}
            className="flex items-center gap-1 text-xs text-accent font-medium"
          >
            <Plus size={14} /> Add link
          </button>
        </div>

        {linksLoading ? (
          <div className="flex justify-center py-8">
            <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : links.length === 0 ? (
          <p className="text-sm text-text-muted text-center py-6">
            No links yet. Use the detector above or add one manually.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {links.map((link, i) => (
              <div
                key={i}
                className={[
                  "rounded-xl border p-4 flex flex-col gap-3 transition-colors",
                  link.is_visible
                    ? "bg-surface border-border"
                    : "bg-transparent border-border-subtle opacity-50",
                ].join(" ")}
              >
                {/* Row 1: drag handle + platform icon + label + controls */}
                <div className="flex items-center gap-2">
                  <GripVertical
                    size={16}
                    className="text-text-muted shrink-0 cursor-grab"
                  />
                  <span className="text-text-muted shrink-0">
                    <PlatformIcon platform={link.platform} />
                  </span>

                  <div className="flex-1 min-w-0">
                    <input
                      value={link.label}
                      onChange={(e) => updateLink(i, "label", e.target.value)}
                      className="w-full bg-transparent text-sm font-medium text-text-primary outline-none"
                      placeholder={platformLabel(link.platform)}
                    />
                    <p className="text-[10px] text-text-muted mt-0.5 truncate">
                      {link.url || "No URL set"}
                    </p>
                  </div>

                  <button
                    onClick={() => toggleVisibility(i)}
                    className="p-1.5 rounded-md text-text-muted hover:text-text-primary transition-colors"
                    aria-label={link.is_visible ? "Hide link" : "Show link"}
                  >
                    {link.is_visible ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                  <button
                    onClick={() => removeLink(i)}
                    className="p-1.5 rounded-md text-text-muted hover:text-error transition-colors"
                    aria-label="Remove link"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {/* Row 2: URL input */}
                <input
                  value={link.url}
                  onChange={(e) => updateLink(i, "url", e.target.value)}
                  placeholder="https://…"
                  className="w-full bg-surface-raised rounded-lg px-3 py-2 text-xs text-text-secondary outline-none focus:ring-1 focus:ring-accent border border-transparent focus:border-accent transition-all"
                />
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 mb-4">
          <Button
            onClick={handleSave}
            loading={saving}
            disabled={saving}
            className="w-full"
          >
            {saved ? "Saved" : "Save Changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}
