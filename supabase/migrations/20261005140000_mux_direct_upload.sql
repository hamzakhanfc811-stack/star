alter table public.videos
  add column if not exists mux_upload_id text;

insert into public.categories (name)
values
  ('All'),
  ('Pakistani Dramas'),
  ('News'),
  ('Music'),
  ('Gaming'),
  ('Entertainment'),
  ('Sports'),
  ('Movies'),
  ('Comedy'),
  ('Education'),
  ('Technology'),
  ('Kids'),
  ('Travel'),
  ('Food'),
  ('Fashion'),
  ('Science'),
  ('Business'),
  ('Islamic'),
  ('Lifestyle'),
  ('Health'),
  ('Automotive'),
  ('Documentary')
on conflict (name) do nothing;

create index if not exists idx_videos_mux_upload_id
  on public.videos(mux_upload_id)
  where mux_upload_id is not null;

drop policy if exists "videos_view_public"
  on public.videos;

create policy "videos_view_public"
  on public.videos
  for select
  using (
    visibility = 'public'
    and status in ('ready', 'published')
  );

drop policy if exists "videos_view_own"
  on public.videos;

create policy "videos_view_own"
  on public.videos
  for select
  using (
    auth.uid() = owner_user_id
  );

insert into storage.buckets (id, name, public)
values ('thumbnails', 'thumbnails', true)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1
    from storage.buckets
    where id = 'thumbnails'
      and public = true
  ) then
    raise exception 'The thumbnails storage bucket must be public for STAR video thumbnails.';
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'star_thumbnails_insert_own'
  ) then
    create policy "star_thumbnails_insert_own"
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'thumbnails'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;
end
$$;
