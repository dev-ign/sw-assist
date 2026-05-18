# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Start dev server (Vite)
npm run build      # Type-check + production build (tsc -b && vite build)
npm run lint       # ESLint
npm run preview    # Preview production build locally
```

No test framework is configured yet.

To generate Supabase TypeScript types:

```bash
npx supabase gen types typescript --project-id nerzwarajaprnbcprpfc > src/types/database.generated.ts
```

## Architecture

**Small World Assist** is an AI music manager web app for independent artists. Mobile-first, dark-themed, subscription-based.

### TypeScript strictness

`tsconfig.app.json` enables `noUnusedLocals`, `noUnusedParameters`, and `erasableSyntaxOnly`. The build will fail on unused variables or parameters — remove them or prefix with `_`. `moduleResolution: "bundler"` is in effect; don't use `require()` or `.js` extension imports.

### Auth & routing flow

`useAuth` (`src/hooks/useAuth.ts`) is the single source of truth for auth state. It holds `session`, `user`, `profile`, and `loading`. It subscribes to Supabase auth changes and fetches the `profiles` row automatically. It also exposes `signOut` and `refreshProfile` — call `refreshProfile()` after any page mutates the `profiles` table so the global state stays in sync.

`App.tsx` uses two route guards:

- `ProtectedRoute` — redirects to `/login` if no user
- `OnboardingGuard` — redirects to `/dashboard` if `profile.onboarding_completed` is already true

Root `/` uses a three-way redirect: unauthenticated → `/signup`, not onboarded → `/onboarding`, otherwise → `/dashboard`.

All protected post-onboarding routes render inside `AppShell` (`src/components/layout/AppShell.tsx`), which provides the page wrapper and `BottomNav`. AppShell renders `<Outlet />` — add new protected pages as child routes of the AppShell `<Route>` in `App.tsx`.

Current routes:

- `/signup`, `/login` — public auth
- `/onboarding` — protected + onboarding guard (standalone, no bottom nav)
- `/dashboard`, `/page`, `/epk`, `/analytics`, `/profile/edit` — protected, inside AppShell
- `/:artistSlug/:pageSlug/epk` — public EPK page (**must be declared before `/:artistSlug/:pageSlug`** in App.tsx or the catch-all will swallow it)
- `/:artistSlug/:pageSlug` — public artist page

### Supabase integration

- Client: `src/lib/supabase.ts` — currently typed as `any`. Swap in the generated `Database` type once `database.generated.ts` exists.
- Manual types: `src/types/database.ts` — source of truth for all table shapes until generated types replace them.
- On signup, a Postgres trigger (`handle_new_user`) auto-inserts `profiles`, `subscriptions`, and `epk` rows. The app never manually inserts these rows.
- All DB mutations go directly through the Supabase client — no intermediate API layer.
- **Mutation pattern for collections** (links, tracks, shows, press photos): delete all existing rows for the user, then bulk-insert the current set. There is no incremental update path.
- `slug` is auto-derived from `artist_name` on save via `generateUniqueSlug(artistName, userId)` in `src/lib/utils.ts` (lowercase, hyphenated, alphanumeric only; appends user-id suffix to guarantee uniqueness).
- `profiles.page_settings` is a JSONB column typed as `PageSettings` in `src/types/database.ts` — contains layout mode, hero label, primary link platform, etc.
- `shows.date` and `tracks.release_date` are stored as `text` in `YYYY-MM-DD` format to match HTML date input values directly.

### Edge functions

Located in `supabase/functions/`. Deploy with:

```bash
supabase functions deploy <function-name>
```

- `track-page-event` — records page view / link click events to `page_analytics`; called from the public `ArtistPage`
- `suggest-epk-headline` — Claude API call to suggest EPK bio headlines

The `ANTHROPIC_API_KEY` secret must be set in Supabase Dashboard → Edge Functions → Manage secrets before deploying AI functions.

### Onboarding

`Onboarding.tsx` owns the full `OnboardingData` state object and passes `data` + `update` down to each step. Steps are pure presentational — they receive props and call `onNext` / `onBack`. On `finish()`, the onboarding page writes to `profiles` (UPDATE) and `links` (INSERT), then navigates to `/dashboard`.

### Artist Page & EPK (public pages)

`ArtistPage.tsx` (`src/pages/public/ArtistPage.tsx`) renders at `/:artistSlug/:pageSlug`. It uses `useColorExtractor` (`src/hooks/useColorExtractor.ts`) to pull accent colors from the profile photo for theming.

colorthief v3 usage — use the **named export**, not the default:

```ts
import { getPaletteSync } from "colorthief";
const colors = getPaletteSync(imgElement, { colorCount: 2 }); // returns Color[] with .hex() method
```

The Odesli API (`https://api.song.link/v1-alpha.1/links?url={encoded}&userCountry=US`) is called directly from the frontend — it's free with no API key. `ODESLI_PLATFORM_MAP` in `src/lib/constants.ts` maps Odesli platform keys to the app's internal `platform` strings.

`EpkPage.tsx` renders at `/:artistSlug/:pageSlug/epk`. Press photos are uploaded to `press-photos/{userId}/photo-{index}.{ext}` (up to 6 slots).

### Design system

Tailwind v4 is configured via `@theme` in `src/index.css` — **no `tailwind.config.js`**. All colors, radii, and fonts are CSS custom properties. Use semantic tokens, not raw hex values.

Key tokens:

- Backgrounds: `--color-black` (#0a0a0a), `--color-surface` (#141414), `--color-surface-raised` (#1c1c1c)
- Accent: `--color-accent` (#7c3aed), `--color-accent-hover` (#6d28d9), `--color-accent-subtle` (#1e1030)
- Text: `--color-text-primary`, `--color-text-secondary`, `--color-text-muted`
- Borders: `--color-border`, `--color-border-subtle`
- Status: `--color-success` (#22c55e), `--color-warning` (#f59e0b), `--color-error` (#ef4444)
- Radius: `--radius-sm` (8px), `--radius-md` (12px), `--radius-lg` (16px), `--radius-xl` (24px)

### UI components

`src/components/ui/` has `Button`, `Input`, `Textarea`. `Button` supports `variant` (primary/secondary/ghost) and `size` (sm/md/lg) props plus a `loading` spinner state. All use `cn()` from `src/lib/utils.ts` (clsx + tailwind-merge). Icons come from `lucide-react`.

### Shared constants

`src/lib/constants.ts` exports all option sets shared across onboarding and profile editing: `GENRES`, `PLATFORM_PRESETS`, `PLATFORM_LABELS`, `SOCIAL_PLATFORMS`, `ODESLI_PLATFORM_MAP`, `PRIMARY_GOALS`, `CAREER_STAGES`, `RELEASE_TIMELINES`. Add new options here, not inline in components.

### Build status

1. **Dashboard** — shell built; AI briefing card is a placeholder
2. **Artist Page** — complete (`/page` editor + public `/:slug/:pageSlug`)
3. **EPK** — complete (`/epk` editor + public `/:slug/:pageSlug/epk`)
4. **Analytics** — route and page stub exist; not yet implemented
5. **AI Briefing** — `generate-daily-briefing` edge function not yet built

### Storage buckets (Supabase, all public)

`profile-assets`, `press-photos`, `epk-pdfs`, `track-previews`

Profile photo: `profile-assets/{userId}/profile.{ext}` with `upsert: true`.

### Subscription tiers

`free` → `rising` → `indie` → `superstar` (stored as text with CHECK constraint on `profiles.subscription_tier`)
