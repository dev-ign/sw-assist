import { ExternalLink } from "lucide-react";
import spotifyLogo from "../../assets/platforms/spotify.svg";
import appleMusicLogo from "../../assets/platforms/apple-music.svg";
import tidalLogo from "../../assets/platforms/tidal.svg";
import youtubeLogo from "../../assets/platforms/youtube.svg";
import amazonMusicLogo from "../../assets/platforms/amazon-music.svg";
import instagramLogo from "../../assets/platforms/instagram.svg";

const logos: Record<string, string> = {
  spotify: spotifyLogo,
  apple_music: appleMusicLogo,
  tidal: tidalLogo,
  youtube: youtubeLogo,
  youtube_music: youtubeLogo,
  amazon_music: amazonMusicLogo,
  instagram: instagramLogo,
};

export function PlatformLogo({ platform, label, size = 24 }: { platform: string; label?: string; size?: number }) {
  const normalizedLabel = label?.toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
  const logo = logos[platform] ?? (normalizedLabel ? logos[normalizedLabel] : undefined);
  if (!logo) return <ExternalLink aria-hidden="true" size={size} />;
  return <img src={logo} alt="" aria-hidden="true" width={size} height={size} />;
}
