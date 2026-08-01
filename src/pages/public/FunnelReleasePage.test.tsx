// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Link, Profile } from "../../types/database";
import { PublicReleasePage } from "./PublicReleasePage";

const profile: Profile = {
  id: "profile-1",
  artist_name: "Jona Ferreira",
  real_name: null,
  bio: null,
  genre: ["Latin", "Reggaeton", "Bachata"],
  location: null,
  profile_photo_url: null,
  banner_photo_url: "https://assets.example/cover.jpg",
  handle: "jona",
  slug: "jona",
  subscription_tier: "free",
  goals: null,
  page_settings: { layout_mode: "funnel" },
  release_title: "Fria",
  release_type: "single",
  release_date: "2026-02-16",
  is_latest_release: true,
  preview_audio_url: null,
  onboarding_completed: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const spotify: Link = {
  id: "link-1",
  profile_id: profile.id,
  platform: "spotify",
  label: "Spotify",
  url: "https://open.spotify.com/track/123",
  icon: null,
  display_order: 0,
  is_visible: true,
  click_count: 0,
  created_at: profile.created_at,
};

afterEach(cleanup);

describe("PublicReleasePage", () => {
  it("renders the release title, optional latest metadata, and artist follow label", () => {
    render(
      <PublicReleasePage
        profile={profile}
        layoutMode="funnel"
        hero={spotify}
        streamingLinks={[spotify]}
        secondaryLinks={[]}
        secondaryCollapsed={false}
        socialLinks={[{ ...spotify, id: "social", platform: "instagram", label: "Instagram", url: "https://instagram.com/jona" }]}
        returnMessage={null}
        returnLink={null}
        gradientStyle={{}}
        heroLabel="Listen now"
        onLinkPress={vi.fn()}
        onPreviewPlay={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Fria" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1, name: "Jona Ferreira" })).not.toBeInTheDocument();
    expect(screen.getByText("Latest Release")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Follow Jona Ferreira" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /preview of/i })).not.toBeInTheDocument();
  });

  it("omits latest-release metadata when disabled", () => {
    render(
      <PublicReleasePage
        profile={{ ...profile, is_latest_release: false }}
        layoutMode="funnel"
        hero={spotify}
        streamingLinks={[spotify]}
        secondaryLinks={[]}
        secondaryCollapsed={false}
        socialLinks={[]}
        returnMessage={null}
        returnLink={null}
        gradientStyle={{}}
        heroLabel="Listen now"
        onLinkPress={vi.fn()}
        onPreviewPlay={vi.fn()}
      />,
    );
    expect(screen.queryByText("Latest Release")).not.toBeInTheDocument();
  });

  it("renders Classic links in configured order with equal-priority styling", () => {
    const apple = {
      ...spotify,
      id: "link-2",
      platform: "apple_music",
      label: "Apple Music",
      url: "https://music.apple.com/us/album/example/1",
      display_order: 1,
    };
    render(
      <PublicReleasePage
        profile={{
          ...profile,
          page_settings: { layout_mode: "classic" },
          preview_audio_url: "https://assets.example/fria.mp3",
        }}
        layoutMode="classic"
        hero={null}
        streamingLinks={[spotify, apple]}
        secondaryLinks={[]}
        secondaryCollapsed={false}
        socialLinks={[]}
        returnMessage={null}
        returnLink={null}
        gradientStyle={{ background: "linear-gradient(rgb(1, 2, 3), rgb(4, 5, 6))" }}
        heroLabel="Listen now"
        onLinkPress={vi.fn()}
        onPreviewPlay={vi.fn()}
      />,
    );

    const links = screen.getAllByRole("link", { name: /Listen to Fria on/ });
    expect(links.map((link) => link.textContent)).toEqual(["Spotify", "Apple Music"]);
    expect(links.every((link) => link.className === "release-classic__button")).toBe(true);
    expect(screen.queryByText("Also available on")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play preview of Fria" })).toBeInTheDocument();
    expect(document.querySelector("main.release-page")).toHaveStyle({
      background: "linear-gradient(rgb(1, 2, 3), rgb(4, 5, 6))",
    });
  });
});
