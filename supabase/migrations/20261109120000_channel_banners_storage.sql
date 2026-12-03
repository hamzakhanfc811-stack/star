-- Public channel banners are displayed on public channel pages.
-- Uploads are restricted to each authenticated owner's user-id folder.
insert into storage.buckets (id, name, public)
values ('channel-banners', 'channel-banners', true)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1
    from storage.buckets
    where id = 'channel-banners'
      and public = true
  ) then
    raise exception 'The channel-banners storage bucket must be public for STAR channel pages.';
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'star_channel_banners_public_read'
  ) then
    create policy "star_channel_banners_public_read"
      on storage.objects
      for select
      to public
      using (bucket_id = 'channel-banners');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'star_channel_banners_insert_own'
  ) then
    create policy "star_channel_banners_insert_own"
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'channel-banners'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;
end
$$;
