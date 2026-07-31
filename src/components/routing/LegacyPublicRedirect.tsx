import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { getArtistPagePath, getEpkPath } from "../../lib/publicUrls";

interface LegacyPublicRedirectProps {
  pageType: "artist_page" | "epk";
}

export function LegacyPublicRedirect({ pageType }: LegacyPublicRedirectProps) {
  const { legacyArtistSlug, legacyPageSlug } = useParams<{
    legacyArtistSlug: string;
    legacyPageSlug: string;
  }>();
  const missingLegacyParams = !legacyArtistSlug || !legacyPageSlug;
  const [destination, setDestination] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!legacyArtistSlug || !legacyPageSlug) return;

    // TODO: remove this resolver when the legacy slug column is retired.
    const legacySlug = `${legacyArtistSlug}/${legacyPageSlug}`;
    supabase
      .from("profiles")
      .select("handle")
      .eq("slug", legacySlug)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error("Failed to resolve legacy public URL", error);
        if (data?.handle) {
          setDestination(
            pageType === "epk"
              ? getEpkPath({ handle: data.handle })
              : getArtistPagePath({ handle: data.handle }),
          );
        }
        setFinished(true);
      });
  }, [legacyArtistSlug, legacyPageSlug, pageType]);

  if (destination) return <Navigate to={destination} replace />;
  if (missingLegacyParams) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center px-6 text-center">
        <p className="text-text-muted">This public page could not be found.</p>
      </div>
    );
  }
  if (!finished) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black flex items-center justify-center px-6 text-center">
      <p className="text-text-muted">This public page could not be found.</p>
    </div>
  );
}
