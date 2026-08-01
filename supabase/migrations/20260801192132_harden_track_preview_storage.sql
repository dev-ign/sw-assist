-- Public playback is intentional for short artist-page previews. Object listing
-- and all mutations remain restricted to the authenticated owner's randomized
-- {uid}/{profile_id}/{uuid}.wav path. The full source song is never uploaded.

update storage.buckets
set
  public = true,
  file_size_limit = 26214400,
  allowed_mime_types = array['audio/wav']::text[]
where id = 'track-previews';

drop policy if exists "storage_public_read" on storage.objects;
create policy "storage_public_read" on storage.objects
  for select
  using (bucket_id in ('profile-assets', 'press-photos', 'epk-pdfs'));

drop policy if exists "track_previews_owner_select" on storage.objects;
drop policy if exists "track_previews_owner_insert" on storage.objects;
drop policy if exists "track_previews_owner_update" on storage.objects;
drop policy if exists "track_previews_owner_delete" on storage.objects;
drop policy if exists "track-previews: public read" on storage.objects;
drop policy if exists "track-previews: authenticated upload" on storage.objects;
drop policy if exists "track-previews: authenticated update" on storage.objects;
drop policy if exists "track-previews: authenticated delete" on storage.objects;

create policy "track_previews_owner_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'track-previews'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "track_previews_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'track-previews'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and lower(storage.extension(name)) = 'wav'
  );

create policy "track_previews_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'track-previews'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'track-previews'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and lower(storage.extension(name)) = 'wav'
  );

create policy "track_previews_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'track-previews'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
