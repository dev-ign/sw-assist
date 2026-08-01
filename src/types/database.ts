export type SubscriptionTier = "free" | "rising" | "indie" | "superstar";
export type SubscriptionStatus = "active" | "cancelled" | "past_due";
export type AiRole = "user" | "assistant";
export type ReleaseType = "single" | "ep" | "album" | "mixtape" | "other";
export type OpportunityType =
  | "playlist_submission"
  | "sync_brief"
  | "blog_feature"
  | "show_opening"
  | "grant";

export interface PageSettings {
  layout_mode?: "classic" | "funnel";
  primary_link_platform?: string | null;
  hero_label?: string | null;
  secondary_display?: "expanded" | "collapsed";
  show_return_message?: boolean;
}

export interface Profile {
  id: string;
  artist_name: string | null;
  real_name: string | null;
  bio: string | null;
  genre: string[] | null;
  location: string | null;
  profile_photo_url: string | null;
  banner_photo_url: string | null;
  handle: string | null;
  /** @deprecated Legacy public path. Use `handle` for routing and lookup. */
  slug: string | null;
  subscription_tier: SubscriptionTier;
  goals: Record<string, unknown> | null;
  page_settings: PageSettings | null;
  release_title: string | null;
  release_type: ReleaseType | null;
  release_date: string | null;
  is_latest_release: boolean;
  preview_audio_url: string | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Link {
  id: string;
  profile_id: string;
  platform: string;
  label: string;
  url: string;
  icon: string | null;
  display_order: number;
  is_visible: boolean;
  click_count: number;
  created_at: string;
}

export interface Track {
  id: string;
  profile_id: string;
  title: string;
  cover_art_url: string | null;
  audio_preview_url: string | null;
  streaming_url: string | null;
  release_date: string | null;
  genre: string | null;
  mood: string[] | null;
  tempo: string | null;
  is_featured: boolean;
  is_on_epk: boolean;
  play_count: number;
  created_at: string;
}

export interface Show {
  id: string;
  profile_id: string;
  venue_name: string;
  city: string;
  date: string;
  ticket_url: string | null;
  is_headline: boolean;
  is_visible: boolean;
  created_at: string;
}

export interface Epk {
  id: string;
  profile_id: string;
  headline: string | null;
  bio_override: string | null;
  selected_track_ids: string[] | null;
  press_photos: string[] | null;
  stats_snapshot: Record<string, unknown> | null;
  custom_sections: Record<string, unknown> | null;
  view_count: number;
  last_generated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiBriefing {
  id: string;
  profile_id: string;
  content: string;
  opportunities: Record<string, unknown> | null;
  tasks: Record<string, unknown> | null;
  insights: Record<string, unknown> | null;
  generated_at: string;
  is_read: boolean;
  created_at: string;
}

export interface Visit {
  id: string;
  profile_id: string;
  link_id: string | null;
  source: "tiktok" | "instagram" | "youtube" | "direct";
  device: "ios" | "android" | "desktop";
  referrer: string | null;
  preferred_platform: string | null;
  visitor_token: string | null;
  created_at: string;
}

export interface Event {
  id: string;
  visit_id: string;
  profile_id: string;
  link_id: string | null;
  event_type: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

type DatabaseRow<T> = { [K in keyof T]: T[K] };
type DatabaseInsert<T, RequiredKey extends keyof T> = Partial<DatabaseRow<T>> &
  Pick<T, RequiredKey>;
type DatabaseUpdate<T> = Partial<DatabaseRow<T>>;

// Supabase Database type map
// Relationships array is required by the Supabase client generics
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: DatabaseRow<Profile>;
        Insert: DatabaseInsert<Profile, "id">;
        Update: DatabaseUpdate<Profile>;
        Relationships: [];
      };
      links: {
        Row: DatabaseRow<Link>;
        Insert: DatabaseInsert<Link, "profile_id" | "platform" | "label" | "url">;
        Update: DatabaseUpdate<Link>;
        Relationships: [];
      };
      tracks: {
        Row: DatabaseRow<Track>;
        Insert: DatabaseInsert<Track, "profile_id" | "title">;
        Update: DatabaseUpdate<Track>;
        Relationships: [];
      };
      shows: {
        Row: DatabaseRow<Show>;
        Insert: DatabaseInsert<Show, "profile_id" | "venue_name" | "city" | "date">;
        Update: DatabaseUpdate<Show>;
        Relationships: [];
      };
      epk: {
        Row: DatabaseRow<Epk>;
        Insert: DatabaseInsert<Epk, "profile_id">;
        Update: DatabaseUpdate<Epk>;
        Relationships: [];
      };
      ai_briefings: {
        Row: DatabaseRow<AiBriefing>;
        Insert: DatabaseInsert<AiBriefing, "profile_id" | "content">;
        Update: DatabaseUpdate<AiBriefing>;
        Relationships: [];
      };
      visits: {
        Row: DatabaseRow<Visit>;
        Insert: DatabaseInsert<Visit, "profile_id" | "source">;
        Update: DatabaseUpdate<Visit>;
        Relationships: [];
      };
      events: {
        Row: DatabaseRow<Event>;
        Insert: DatabaseInsert<Event, "visit_id" | "profile_id" | "event_type">;
        Update: DatabaseUpdate<Event>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      claim_profile_handle: {
        Args: { requested_handle: string; allow_suffix?: boolean };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
