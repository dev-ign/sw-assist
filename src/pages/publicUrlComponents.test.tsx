// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PageEditor } from "./artist-page/PageEditor";
import { EpkEditor } from "./epk/EpkEditor";
import { EditProfile } from "./profile/EditProfile";

const testState = vi.hoisted(() => ({
  profileAvailability: null as { id: string } | null,
  profileUpdates: [] as Array<Record<string, unknown>>,
  profileUpdateError: null as { code: string; message: string } | null,
  rpcError: null as { code: string; message: string } | null,
  refreshProfile: vi.fn(),
}));

const profile = {
  id: "user-1",
  artist_name: "Jona Ferreira",
  real_name: null,
  bio: "Artist bio",
  genre: ["Pop"],
  location: "New York",
  profile_photo_url: null,
  banner_photo_url: null,
  handle: "jona",
  slug: "jona/old-page",
  subscription_tier: "free",
  goals: {},
  page_settings: {},
  release_title: null,
  release_type: null,
  release_date: null,
  is_latest_release: false,
  preview_audio_url: null as string | null,
  onboarding_completed: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const user = { id: "user-1" };

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user,
    profile,
    refreshProfile: testState.refreshProfile,
  }),
}));

vi.mock("../lib/supabase", () => {
  function resultFor(table: string) {
    if (table === "profiles") {
      return { data: testState.profileAvailability, error: null };
    }
    return { data: table === "epk" ? null : [], error: null };
  }

  function from(table: string) {
    let result: {
      data: unknown;
      error: { code: string; message: string } | null;
    } = resultFor(table);
    const builder = {
      select: () => builder,
      update: (payload: Record<string, unknown>) => {
        if (table === "profiles") testState.profileUpdates.push(payload);
        result = {
          data: null,
          error: table === "profiles" ? testState.profileUpdateError : null,
        };
        return builder;
      },
      delete: () => builder,
      insert: () => {
        result = { data: null, error: null };
        return builder;
      },
      eq: () => builder,
      neq: () => builder,
      order: () => builder,
      maybeSingle: () => Promise.resolve(result),
      then: (
        resolve: (value: typeof result) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => Promise.resolve(result).then(resolve, reject),
    };
    return builder;
  }

  return {
    supabase: {
      from,
      rpc: () => Promise.resolve({ data: "jona", error: testState.rpcError }),
      storage: {
        from: () => ({
          upload: () => Promise.resolve({ error: null }),
          remove: () => Promise.resolve({ error: null }),
          getPublicUrl: () => ({ data: { publicUrl: "https://assets.test/photo.jpg" } }),
        }),
      },
      auth: {
        getSession: () => Promise.resolve({ data: { session: null } }),
      },
    },
  };
});

beforeEach(() => {
  testState.profileAvailability = null;
  testState.profileUpdates.length = 0;
  testState.profileUpdateError = null;
  testState.rpcError = null;
  testState.refreshProfile.mockReset();
  profile.preview_audio_url = null;
});

afterEach(cleanup);

describe("canonical public URL components", () => {
  it("Page Editor reads the persisted handle without deriving it from artist name", async () => {
    render(<PageEditor />);

    expect(await screen.findByDisplayValue("jona")).toBeInTheDocument();
    const preview = screen.getByRole("link", { name: /preview/i });
    expect(preview).toHaveAttribute("href", "/jona");
    expect(preview).not.toHaveAttribute("href", expect.stringContaining("jona-ferreira"));
  });

  it("orders the page editor from detection through links", async () => {
    render(<PageEditor />);

    await screen.findByDisplayValue("jona");
    const headings = [
      "Song Detection",
      "Cover Art",
      "Release Details",
      "Page URL",
      "Page Layout",
      "Layout Options",
      "Links",
    ].map((name) => screen.getByRole("heading", { name }));

    headings.slice(0, -1).forEach((heading, index) => {
      expect(
        heading.compareDocumentPosition(headings[index + 1]) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  it("shows a duplicate-handle error and never reports the failed save as saved", async () => {
    testState.profileAvailability = { id: "another-user" };
    render(<PageEditor />);

    const input = await screen.findByDisplayValue("jona");
    fireEvent.change(screen.getByLabelText("Release title"), { target: { value: "Fria" } });
    fireEvent.change(input, { target: { value: "taken-handle" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);

    expect(
      await screen.findByText("That public URL is already taken. Choose another handle."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("saves release details through the shared profile update pathway", async () => {
    profile.preview_audio_url = "https://assets.test/fria.mp3";
    render(<PageEditor />);

    fireEvent.change(await screen.findByLabelText("Release title"), { target: { value: "Fria" } });
    fireEvent.change(screen.getByLabelText("Release type"), { target: { value: "single" } });
    fireEvent.change(screen.getByLabelText("Release date"), { target: { value: "2026-02-16" } });
    await screen.findByText("Current preview");
    fireEvent.click(screen.getByRole("switch", { name: "Mark as latest release" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);

    await waitFor(() => expect(testState.profileUpdates).toHaveLength(1));
    expect(testState.profileUpdates[0]).toMatchObject({
      release_title: "Fria",
      release_type: "single",
      release_date: "2026-02-16",
      is_latest_release: true,
      preview_audio_url: "https://assets.test/fria.mp3",
    });
  });

  it("uses the same save pathway from the bottom control", async () => {
    render(<PageEditor />);
    fireEvent.change(await screen.findByLabelText("Release title"), {
      target: { value: "Fria" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(testState.profileUpdates).toHaveLength(1));
    expect(testState.profileUpdates[0]).toMatchObject({ release_title: "Fria" });
  });

  it("shows profile save errors globally and preserves form state", async () => {
    testState.profileUpdateError = {
      code: "PGRST204",
      message: "Could not find a column in the schema cache",
    };
    render(<PageEditor />);
    const title = await screen.findByLabelText("Release title");
    fireEvent.change(title, { target: { value: "Keep This Title" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn’t save your page settings. Please try again.",
    );
    expect(title).toHaveValue("Keep This Title");
    expect(screen.getByText("Page URL").nextElementSibling).not.toContainElement(
      screen.getByRole("alert"),
    );
  });

  it("EPK Preview and Copy use the identical canonical URL", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<EpkEditor />);

    const preview = await screen.findByRole("link", { name: /preview/i });
    const publicUrl = preview.getAttribute("href");
    expect(publicUrl).toMatch(/\/jona\/epk$/);

    const displayedUrl = screen.getByText(/jona\/epk$/);
    fireEvent.click(displayedUrl.closest("button")!);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(publicUrl));
  });

  it("editing the artist name does not write slug or handle", async () => {
    render(
      <MemoryRouter>
        <EditProfile />
      </MemoryRouter>,
    );

    const artistName = await screen.findByLabelText("Artist name");
    fireEvent.change(artistName, { target: { value: "A New Display Name" } });
    fireEvent.click(screen.getAllByRole("button", { name: /save/i })[0]);

    await waitFor(() => expect(testState.profileUpdates).toHaveLength(1));
    expect(testState.profileUpdates[0]).toMatchObject({
      artist_name: "A New Display Name",
    });
    expect(testState.profileUpdates[0]).not.toHaveProperty("slug");
    expect(testState.profileUpdates[0]).not.toHaveProperty("handle");
  });
});
