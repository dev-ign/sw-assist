import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../hooks/useAuth";
import { PLATFORM_LABELS } from "../../lib/constants";

// ─── Types ────────────────────────────────────────────────────────────────────

type DateRange = "1d" | "7d" | "30d" | "all";

interface Breakdown {
  label: string;
  count: number;
}

interface AnalyticsData {
  visits: number;
  clicks: number;
  platformBreakdown: Breakdown[];
  sourceBreakdown: Breakdown[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getStartDate(range: DateRange): string | null {
  if (range === "all") return null;
  const d = new Date();
  d.setDate(d.getDate() - (range === "1d" ? 1 : 30));
  return d.toISOString();
}

function platformLabel(eventType: string): string {
  const key = eventType.replace("click_", "");
  if (PLATFORM_LABELS[key]) return PLATFORM_LABELS[key];
  const raw = key.replace(/_/g, " ");
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function sourceLabel(source: string): string {
  switch (source) {
    case "tiktok":
      return "TikTok";
    case "instagram":
      return "Instagram";
    case "youtube":
      return "YouTube";
    default:
      return "Direct";
  }
}

function groupBy(items: string[]): Breakdown[] {
  const counts: Record<string, number> = {};
  for (const item of items) {
    counts[item] = (counts[item] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-3">
      {children}
    </p>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex-1 flex flex-col items-center gap-1 bg-surface rounded-xl py-4 px-2">
      <p className="text-xl font-bold text-text-primary">{value}</p>
      <p className="text-[10px] text-text-muted uppercase tracking-wider text-center">
        {label}
      </p>
    </div>
  );
}

function BarRow({
  label,
  count,
  total,
}: {
  label: string;
  count: number;
  total: number;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-text-secondary truncate">{label}</p>
        <div className="flex items-center gap-2 shrink-0">
          <p className="text-xs text-text-muted tabular-nums">{count}</p>
          <p className="text-xs font-medium text-text-primary tabular-nums w-8 text-right">
            {pct}%
          </p>
        </div>
      </div>
      <div className="h-1 bg-surface-raised rounded-full overflow-hidden">
        <div
          className="h-full bg-accent rounded-full transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function Analytics() {
  const { profile } = useAuth();

  const [dateRange, setDateRange] = useState<DateRange>("7d");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) return;

    async function load() {
      setLoading(true);

      const startDate = getStartDate(dateRange);
      const profileId = profile!.id;

      const visitQuery = supabase
        .from("visits")
        .select("source")
        .eq("profile_id", profileId);

      const eventQuery = supabase
        .from("events")
        .select("event_type")
        .eq("profile_id", profileId)
        .like("event_type", "click_%");

      if (startDate) {
        visitQuery.gte("created_at", startDate);
        eventQuery.gte("created_at", startDate);
      }

      const [{ data: visitRows }, { data: eventRows }] = await Promise.all([
        visitQuery,
        eventQuery,
      ]);

      const visits = visitRows?.length ?? 0;
      const clicks = eventRows?.length ?? 0;

      const platformBreakdown = groupBy(
        (eventRows ?? []).map((e) => platformLabel(e.event_type)),
      );

      const sourceBreakdown = groupBy(
        (visitRows ?? []).map((v) => sourceLabel(v.source)),
      );

      setData({ visits, clicks, platformBreakdown, sourceBreakdown });
      setLoading(false);
    }

    load();
  }, [profile, dateRange]);

  const DATE_RANGES: { value: DateRange; label: string }[] = [
    { value: "1d", label: "1d" },
    { value: "7d", label: "7d" },
    { value: "30d", label: "30d" },
    { value: "all", label: "All" },
  ];

  const convRate =
    data && data.visits > 0
      ? `${Math.round((data.clicks / data.visits) * 100)}%`
      : "—";

  return (
    <div className="min-h-screen bg-black">
      {/* Sticky header */}
      <div className="sticky top-0 z-10 bg-black/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text-primary leading-tight">
            Analytics
          </p>
          <p className="text-[11px] text-text-muted leading-tight">
            Your page performance
          </p>
        </div>
        <div className="flex rounded-xl border border-border bg-surface overflow-hidden shrink-0">
          {DATE_RANGES.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setDateRange(value)}
              className={[
                "px-3 py-1.5 text-xs font-medium transition-colors",
                dateRange === value
                  ? "bg-accent text-white"
                  : "text-text-secondary hover:text-text-primary",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="px-4 pt-5 pb-8 flex flex-col gap-6">
        {loading ? (
          <div className="flex justify-center pt-16">
            <div className="w-6 h-6 border-2 border-border border-t-text-secondary rounded-full animate-spin" />
          </div>
        ) : data && data.visits === 0 ? (
          <div className="flex flex-col items-center justify-center pt-16 gap-2 text-center px-6">
            <p className="text-sm font-medium text-text-secondary">
              No visits yet
            </p>
            <p className="text-xs text-text-muted">
              Share your page to start tracking performance
            </p>
          </div>
        ) : (
          <>
            {/* Stat cards */}
            <div className="flex gap-2">
              <StatCard label="Visits" value={String(data?.visits ?? 0)} />
              <StatCard label="Clicks" value={String(data?.clicks ?? 0)} />
              <StatCard label="Conversion" value={convRate} />
            </div>

            {/* Clicks by platform */}
            {data && data.platformBreakdown.length > 0 && (
              <div>
                <SectionLabel>Clicks by Platform</SectionLabel>
                <div className="flex flex-col gap-3">
                  {data.platformBreakdown.map(({ label, count }) => (
                    <BarRow
                      key={label}
                      label={label}
                      count={count}
                      total={data.clicks}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Traffic by source */}
            {data && data.sourceBreakdown.length > 0 && (
              <div>
                <SectionLabel>Traffic Source</SectionLabel>
                <div className="flex flex-col gap-3">
                  {data.sourceBreakdown.map(({ label, count }) => (
                    <BarRow
                      key={label}
                      label={label}
                      count={count}
                      total={data.visits}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
