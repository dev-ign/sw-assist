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
    let result = resultFor(table);
    const builder = {
      select: () => builder,
      update: (payload: Record<string, unknown>) => {
        if (table === "profiles") testState.profileUpdates.push(payload);
        result = { data: null, error: null };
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
  testState.rpcError = null;
  testState.refreshProfile.mockReset();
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

  it("shows a duplicate-handle error and never reports the failed save as saved", async () => {
    testState.profileAvailability = { id: "another-user" };
    render(<PageEditor />);

    const input = await screen.findByDisplayValue("jona");
    fireEvent.change(input, { target: { value: "taken-handle" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);

    expect(
      await screen.findByText("That public URL is already taken. Choose another handle."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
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
