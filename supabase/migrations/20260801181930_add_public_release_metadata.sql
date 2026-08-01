-- Release metadata for the funnel-oriented public artist page.
-- Existing rows remain valid: title and release_type are nullable for legacy pages.
-- New/edited funnel pages enforce a title in the application.

alter table public.profiles
  add column if not exists release_title text,
  add column if not exists release_type text,
  add column if not exists release_date date,
  add column if not exists is_latest_release boolean not null default false,
  add column if not exists preview_audio_url text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_release_type_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_release_type_check
      check (
        release_type is null
        or release_type in ('single', 'ep', 'album', 'mixtape', 'other')
      );
  end if;
end $$;

comment on column public.profiles.release_title is
  'Title of the release featured on the public funnel page.';
comment on column public.profiles.preview_audio_url is
  'Artist-authorized HTTPS audio preview URL; never scraped from a streaming service.';

-- Rollback (manual, intentionally not executed):
-- alter table public.profiles drop constraint if exists profiles_release_type_check;
-- alter table public.profiles
--   drop column if exists preview_audio_url,
--   drop column if exists is_latest_release,
--   drop column if exists release_date,
--   drop column if exists release_type,
--   drop column if exists release_title;
