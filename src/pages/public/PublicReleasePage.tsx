import { useState } from "react";
import { Music2 } from "lucide-react";
import type { CSSProperties } from "react";
import type { Link, Profile } from "../../types/database";
import { buildReleaseMetadata, getPlatformLabel, getReleaseTitle } from "./releasePage.utils";
import { PlatformLogo } from "./PlatformLogo";
import { ReleasePreviewPlayer } from "./ReleasePreviewPlayer";

interface PublicReleasePageProps {
  profile: Profile;
  layoutMode: "classic" | "funnel";
  hero: Link | null;
  streamingLinks: Link[];
  secondaryLinks: Link[];
  secondaryCollapsed: boolean;
  socialLinks: Link[];
  returnMessage: string | null;
  returnLink: Link | null;
  gradientStyle: CSSProperties;
  heroLabel: string;
  onLinkPress: (link: Link, section: "streaming" | "social", position: number, isPrimary: boolean) => void;
  onPreviewPlay: () => void;
}

function ReturningVisitorToast({ message, link, onPress }: { message: string; link: Link | null; onPress: () => void }) {
  const content = <><Music2 aria-hidden="true" size={11} /><span>{message}</span></>;
  if (link) {
    return <button type="button" className="release-return-toast" onClick={onPress}>{content}</button>;
  }
  return <div className="release-return-toast" role="status" aria-live="polite">{content}</div>;
}

export function PublicReleasePage({
  profile,
  layoutMode,
  hero,
  streamingLinks,
  secondaryLinks,
  secondaryCollapsed,
  socialLinks,
  returnMessage,
  returnLink,
  gradientStyle,
  heroLabel,
  onLinkPress,
  onPreviewPlay,
}: PublicReleasePageProps) {
  const [showSecondary, setShowSecondary] = useState(!secondaryCollapsed);
  const title = getReleaseTitle(profile);
  const metadata = buildReleaseMetadata(profile);
  const genres = profile.genre?.slice(0, 5) ?? [];
  const previewUrl = profile.preview_audio_url;

  return (
    <main className="release-page" style={gradientStyle}>
      {returnMessage && (
        <ReturningVisitorToast
          message={returnMessage}
          link={returnLink}
          onPress={() => returnLink && onLinkPress(returnLink, "streaming", 0, returnLink.id === hero?.id)}
        />
      )}

      <div className="release-page__inner">
        <header className="release-header">
          {profile.banner_photo_url ? (
            <img
              className="release-artwork"
              src={profile.banner_photo_url}
              crossOrigin="anonymous"
              alt={`Cover art for ${title}${profile.artist_name ? ` by ${profile.artist_name}` : ""}`}
            />
          ) : (
            <div className="release-artwork release-artwork--empty" role="img" aria-label={`No cover art available for ${title}`}>
              <Music2 aria-hidden="true" size={40} />
            </div>
          )}

          <div className="release-header__content">
            <div className="release-header__title-row">
              <div className="release-header__copy">
                <h1>{title}</h1>
                {genres.length > 0 && (
                  <div className="release-genres" aria-label="Genres">
                    {genres.map((genre) => <span key={genre}>{genre}</span>)}
                  </div>
                )}
                {metadata.length > 0 && (
                  <div className="release-metadata" aria-label="Release details">
                    {metadata.map((item) => <span key={item}>{item}</span>)}
                  </div>
                )}
              </div>
              {previewUrl && (
                <ReleasePreviewPlayer src={previewUrl} title={title} onPlay={onPreviewPlay} />
              )}
            </div>
          </div>
        </header>

        <div className={`release-actions release-actions--${layoutMode}`}>
          {layoutMode === "funnel" && hero && (
            <section className="release-primary" aria-labelledby="listen-now-heading">
              <h2 id="listen-now-heading">{heroLabel}</h2>
              <a
                href={hero.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`release-primary__button release-primary__button--${hero.platform}`}
                onClick={() => onLinkPress(hero, "streaming", 0, true)}
              >
                <PlatformLogo platform={hero.platform} label={getPlatformLabel(hero)} />
                <span>{getPlatformLabel(hero)}</span>
              </a>
            </section>
          )}

          {layoutMode === "classic" && streamingLinks.length > 0 && (
            <section className="release-classic" aria-labelledby="classic-listen-heading">
              <h2 id="classic-listen-heading">Listen now</h2>
              <div className="release-classic__grid">
                {streamingLinks.map((link, index) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="release-classic__button"
                    onClick={() => onLinkPress(link, "streaming", index, false)}
                    aria-label={`Listen to ${title} on ${getPlatformLabel(link)}`}
                  >
                    <PlatformLogo platform={link.platform} label={getPlatformLabel(link)} />
                    <span>{getPlatformLabel(link)}</span>
                  </a>
                ))}
              </div>
            </section>
          )}

          {layoutMode === "funnel" && secondaryLinks.length > 0 && (
            <section className="release-link-section" aria-labelledby="also-available-heading">
              {secondaryCollapsed && (
                <button
                  type="button"
                  id="also-available-heading"
                  className="release-secondary-toggle"
                  onClick={() => setShowSecondary((value) => !value)}
                  aria-expanded={showSecondary}
                >
                  {showSecondary ? "Hide other platforms" : `Also available on (${secondaryLinks.length})`}
                </button>
              )}
              {(!secondaryCollapsed || showSecondary) && (
                <>
                  {!secondaryCollapsed && <h2 id="also-available-heading">Also available on</h2>}
                  <div className="release-icon-links">
                    {secondaryLinks.map((link, index) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onLinkPress(link, "streaming", index + 1, false)}
                        aria-label={`Listen to ${title} on ${getPlatformLabel(link)}`}
                      >
                        <PlatformLogo platform={link.platform} label={getPlatformLabel(link)} />
                      </a>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          {socialLinks.length > 0 && (
            <section className="release-link-section" aria-labelledby="follow-artist-heading">
              <h2 id="follow-artist-heading">Follow {profile.artist_name || "the artist"}</h2>
              <div className="release-icon-links release-icon-links--social">
                {socialLinks.map((link, index) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onLinkPress(link, "social", index, false)}
                    aria-label={`Follow ${profile.artist_name || "the artist"} on ${getPlatformLabel(link)}`}
                  >
                    <PlatformLogo platform={link.platform} label={getPlatformLabel(link)} size={32} />
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
