-- Phase 4: Guided Funnel UI
-- Adds page_settings JSONB column to profiles for funnel configuration
-- (layout_mode, primary_link_platform, hero_label, secondary_display)

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS page_settings jsonb NOT NULL DEFAULT '{}';
