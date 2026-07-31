import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./hooks/useAuth";
import { AppShell } from "./components/layout/AppShell";
import { SignUp } from "./pages/auth/SignUp";
import { Login } from "./pages/auth/Login";
import { Onboarding } from "./pages/onboarding/Onboarding";
import { Dashboard } from "./pages/dashboard/Dashboard";
import { EditProfile } from "./pages/profile/EditProfile";
import { PageEditor } from "./pages/artist-page/PageEditor";
import { EpkEditor } from "./pages/epk/EpkEditor";
import { ArtistPage } from "./pages/public/ArtistPage";
import { EpkPage } from "./pages/public/EpkPage";
import { Analytics } from "./pages/analytics/Analytics";
import { LegacyPublicRedirect } from "./components/routing/LegacyPublicRedirect";
import {
  PUBLIC_ARTIST_ROUTE_PATTERN,
  PUBLIC_EPK_ROUTE_PATTERN,
} from "./lib/publicUrls";

function Spinner() {
  return (
    <div className="min-h-screen bg-[var(--color-black)] flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function OnboardingGuard({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <Spinner />;
  if (profile?.onboarding_completed)
    return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const { user, profile, loading } = useAuth();
  if (loading) return <Spinner />;

  return (
    <Routes>
      {/* ── Public auth ── */}
      <Route path="/signup" element={<SignUp />} />
      <Route path="/login" element={<Login />} />

      {/* ── Onboarding (standalone, no bottom nav) ── */}
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingGuard>
              <Onboarding />
            </OnboardingGuard>
          </ProtectedRoute>
        }
      />

      {/* ── App shell (protected, with bottom nav) ── */}
      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/page" element={<PageEditor />} />
        <Route path="/epk" element={<EpkEditor />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/profile/edit" element={<EditProfile />} />
      </Route>

      {/* Canonical public routes: specific EPK route must come first. */}
      <Route path={PUBLIC_EPK_ROUTE_PATTERN} element={<EpkPage />} />
      <Route path={PUBLIC_ARTIST_ROUTE_PATTERN} element={<ArtistPage />} />

      {/* Temporary compatibility for previously shared two-part URLs. */}
      <Route
        path="/:legacyArtistSlug/:legacyPageSlug/epk"
        element={<LegacyPublicRedirect pageType="epk" />}
      />
      <Route
        path="/:legacyArtistSlug/:legacyPageSlug"
        element={<LegacyPublicRedirect pageType="artist_page" />}
      />

      {/* ── Root redirect ── */}
      <Route
        path="/"
        element={
          !user ? (
            <Navigate to="/signup" replace />
          ) : !profile?.onboarding_completed ? (
            <Navigate to="/onboarding" replace />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />

      {/* ── Catch-all ── */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
