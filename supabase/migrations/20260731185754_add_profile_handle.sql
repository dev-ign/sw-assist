begin;

set local lock_timeout = '10s';
set local statement_timeout = '120s';

alter table public.profiles add column if not exists handle text;

comment on column public.profiles.handle is
  'Canonical unique public artist handle used by /:handle and /:handle/epk.';

create or replace function public._migration_normalize_handle(source_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(
    both '-'
    from regexp_replace(
      regexp_replace(lower(coalesce(source_value, '')), '[^a-z0-9]+', '-', 'g'),
      '-{2,}',
      '-',
      'g'
    )
  );
$$;

do $$
declare
  profile_record record;
  legacy_last_segment text;
  base_candidate text;
  candidate text;
  candidate_suffix integer;
  reserved_handles constant text[] := array[
    'signup', 'login', 'logout', 'onboarding', 'dashboard', 'page', 'epk',
    'analytics', 'profile', 'settings', 'account', 'admin', 'api', 'auth',
    'support', 'help', 'privacy', 'terms'
  ];
begin
  for profile_record in
    select id, artist_name, slug, handle, created_at
    from public.profiles
    where handle is null or btrim(handle) = ''
    order by created_at nulls last, id
  loop
    legacy_last_segment := nullif(
      regexp_replace(coalesce(profile_record.slug, ''), '^.*/', ''),
      ''
    );

    base_candidate := public._migration_normalize_handle(
      coalesce(legacy_last_segment, profile_record.artist_name, '')
    );

    if base_candidate = '' then
      base_candidate := 'artist-' || left(replace(profile_record.id::text, '-', ''), 8);
    end if;

    base_candidate := trim(both '-' from left(base_candidate, 40));

    if char_length(base_candidate) < 3 then
      base_candidate := 'artist-' || left(replace(profile_record.id::text, '-', ''), 8);
    end if;

    if base_candidate = any(reserved_handles) then
      base_candidate := left('artist-' || base_candidate, 40);
    end if;

    candidate := base_candidate;
    candidate_suffix := 2;

    while exists (
      select 1 from public.profiles
      where handle = candidate and id <> profile_record.id
    ) loop
      candidate := left(
        base_candidate,
        40 - char_length(candidate_suffix::text) - 1
      ) || '-' || candidate_suffix::text;
      candidate_suffix := candidate_suffix + 1;

      if candidate_suffix > 10000 then
        raise exception 'Unable to allocate unique handle for profile %', profile_record.id;
      end if;
    end loop;

    update public.profiles set handle = candidate where id = profile_record.id;
  end loop;
end;
$$;

do $$
begin
  if exists (select 1 from public.profiles where handle is null or btrim(handle) = '') then
    raise exception 'Profile handle backfill failed: null or empty handles remain.';
  end if;
  if exists (select handle from public.profiles group by handle having count(*) > 1) then
    raise exception 'Profile handle backfill failed: duplicate handles remain.';
  end if;
end;
$$;

alter table public.profiles alter column handle set not null;

alter table public.profiles drop constraint if exists profiles_handle_length_check;
alter table public.profiles add constraint profiles_handle_length_check
  check (char_length(handle) between 3 and 40);

alter table public.profiles drop constraint if exists profiles_handle_format_check;
alter table public.profiles add constraint profiles_handle_format_check
  check (handle ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$');

alter table public.profiles drop constraint if exists profiles_handle_reserved_check;
alter table public.profiles add constraint profiles_handle_reserved_check
  check (handle <> all (array[
    'signup', 'login', 'logout', 'onboarding', 'dashboard', 'page', 'epk',
    'analytics', 'profile', 'settings', 'account', 'admin', 'api', 'auth',
    'support', 'help', 'privacy', 'terms'
  ]::text[]));

create unique index if not exists profiles_handle_unique on public.profiles (handle);

-- New profiles need a temporary valid handle until onboarding claims the artist name.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    id, artist_name, slug, handle, subscription_tier, onboarding_completed
  ) values (
    new.id,
    '',
    '',
    'artist-' || left(replace(new.id::text, '-', ''), 8),
    'free',
    false
  ) on conflict (id) do nothing;

  insert into public.epk (profile_id)
  values (new.id)
  on conflict (profile_id) do nothing;

  return new;
end;
$$;

-- This function is invoked by the auth.users trigger, not through the Data API.
-- Prevent anon/authenticated clients from calling the SECURITY DEFINER function.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop policy if exists "profiles_owner_update" on public.profiles;
create policy "profiles_owner_update" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_public_by_handle" on public.profiles;
create policy "profiles_public_by_handle" on public.profiles
  for select to anon, authenticated
  using (handle is not null and handle <> '');

create or replace function public.claim_profile_handle(
  requested_handle text,
  allow_suffix boolean default false
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  base_handle text;
  candidate text;
  candidate_suffix integer := 2;
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  base_handle := trim(
    both '-'
    from regexp_replace(
      regexp_replace(lower(coalesce(requested_handle, '')), '[^a-z0-9]+', '-', 'g'),
      '-{2,}',
      '-',
      'g'
    )
  );

  if char_length(base_handle) < 3
     or char_length(base_handle) > 40
     or base_handle !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Invalid public handle' using errcode = '22023';
  end if;

  if base_handle = any (array[
    'signup', 'login', 'logout', 'onboarding', 'dashboard', 'page', 'epk',
    'analytics', 'profile', 'settings', 'account', 'admin', 'api', 'auth',
    'support', 'help', 'privacy', 'terms'
  ]::text[]) then
    raise exception 'Reserved public handle' using errcode = '22023';
  end if;

  candidate := base_handle;

  loop
    begin
      update public.profiles
      set handle = candidate, updated_at = now()
      where id = current_user_id;

      if not found then
        raise exception 'Profile not found' using errcode = 'P0002';
      end if;

      return candidate;
    exception when unique_violation then
      if not allow_suffix then
        raise exception 'Public handle is already taken' using errcode = '23505';
      end if;

      candidate := left(
        base_handle,
        40 - char_length(candidate_suffix::text) - 1
      ) || '-' || candidate_suffix::text;
      candidate_suffix := candidate_suffix + 1;

      if candidate_suffix > 100 then
        raise exception 'Unable to allocate public handle' using errcode = 'P0001';
      end if;
    end;
  end loop;
end;
$$;

revoke all on function public.claim_profile_handle(text, boolean) from public;
grant execute on function public.claim_profile_handle(text, boolean) to authenticated;

drop function if exists public._migration_normalize_handle(text);

-- TODO: remove profiles.slug and profiles_public_by_slug after legacy redirects
-- and old-to-new URL mappings have been verified in production.

commit;
