-- =========================================================
-- STAR - COMPLETE SUPABASE DATABASE SCHEMA
-- =========================================================
-- Safe to rerun.
-- Does NOT drop STAR tables.
-- Does NOT delete existing data.
-- PostgreSQL / Supabase compatible.
-- =========================================================


-- =========================================================
-- 1. EXTENSIONS
-- =========================================================

create extension if not exists pgcrypto;


-- =========================================================
-- 2. PROFILES
-- =========================================================

create table if not exists public.profiles (
  id uuid primary key
    references auth.users(id)
    on delete cascade,

  username text unique,
  full_name text,
  avatar_url text,
  bio text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- =========================================================
-- 3. CHANNELS
-- =========================================================

create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),

  owner_user_id uuid not null unique
    references public.profiles(id)
    on delete cascade,

  name text not null,
  handle text unique,
  description text,

  avatar_url text,
  banner_url text,

  subscriber_count integer not null default 0,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- =========================================================
-- 4. CATEGORIES
-- =========================================================

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),

  name text not null unique,

  created_at timestamptz not null default now()
);


-- =========================================================
-- 5. VIDEOS
-- =========================================================

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),

  channel_id uuid
    references public.channels(id)
    on delete set null,

  owner_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  title text not null,
  description text,

  thumbnail_url text,

  mux_asset_id text,
  mux_playback_id text,
  mux_upload_id text,

  duration integer default 0,

  visibility text not null default 'public'
    check (
      visibility in (
        'public',
        'private',
        'unlisted'
      )
    ),

  status text not null default 'draft'
    check (
      status in (
        'draft',
        'processing',
        'ready',
        'published',
        'failed',
        'deleted'
      )
    ),

  deleted_at timestamptz,

  is_short boolean not null default false,

  category_id uuid
    references public.categories(id),

  view_count integer not null default 0,
  like_count integer not null default 0,
  dislike_count integer not null default 0,
  comment_count integer not null default 0,

  published_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- =========================================================
-- 6. SUBSCRIPTIONS
-- =========================================================

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),

  subscriber_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  channel_id uuid not null
    references public.channels(id)
    on delete cascade,

  created_at timestamptz not null default now(),

  unique (
    subscriber_user_id,
    channel_id
  )
);


-- =========================================================
-- 7. VIDEO LIKES / DISLIKES
-- =========================================================
-- Existing STAR frontend uses video_likes.
-- One reaction per user per video.

create table if not exists public.video_likes (
  id uuid primary key default gen_random_uuid(),

  video_id uuid not null
    references public.videos(id)
    on delete cascade,

  user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  reaction text not null
    check (
      reaction in (
        'like',
        'dislike'
      )
    ),

  created_at timestamptz not null default now(),

  unique (
    video_id,
    user_id
  )
);


-- =========================================================
-- 8. COMMENTS
-- =========================================================

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),

  video_id uuid not null
    references public.videos(id)
    on delete cascade,

  user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  parent_comment_id uuid
    references public.comments(id)
    on delete cascade,

  body text not null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  deleted_at timestamptz
);


-- =========================================================
-- 9. COMMENT REACTIONS
-- =========================================================

create table if not exists public.comment_reactions (
  id uuid primary key default gen_random_uuid(),

  comment_id uuid not null
    references public.comments(id)
    on delete cascade,

  user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  reaction text not null
    check (
      reaction in (
        'like',
        'dislike'
      )
    ),

  created_at timestamptz not null default now(),

  unique (
    comment_id,
    user_id
  )
);


-- =========================================================
-- 10. NOTIFICATIONS
-- =========================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),

  recipient_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  actor_user_id uuid
    references public.profiles(id)
    on delete set null,

  type text not null,

  video_id uuid
    references public.videos(id)
    on delete set null,

  comment_id uuid
    references public.comments(id)
    on delete set null,

  channel_id uuid
    references public.channels(id)
    on delete set null,

  message text,

  metadata jsonb not null default '{}'::jsonb,

  is_read boolean not null default false,

  created_at timestamptz not null default now()
);


-- =========================================================
-- 11. PLAYLISTS
-- =========================================================

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),

  owner_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  name text not null,
  description text,

  visibility text not null default 'private'
    check (
      visibility in (
        'public',
        'private'
      )
    ),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- =========================================================
-- 12. PLAYLIST VIDEOS
-- =========================================================

create table if not exists public.playlist_videos (
  id uuid primary key default gen_random_uuid(),

  playlist_id uuid not null
    references public.playlists(id)
    on delete cascade,

  video_id uuid not null
    references public.videos(id)
    on delete cascade,

  position integer not null default 0,

  created_at timestamptz not null default now(),

  unique (
    playlist_id,
    video_id
  )
);


-- =========================================================
-- 13. GIFTS
-- =========================================================

create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),

  name text not null,

  icon text,
  image_url text,

  price numeric(10,2) not null default 0,

  active boolean not null default true,

  created_at timestamptz not null default now()
);


-- =========================================================
-- 14. GIFT TRANSACTIONS
-- =========================================================

create table if not exists public.gift_transactions (
  id uuid primary key default gen_random_uuid(),

  sender_user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  recipient_user_id uuid
    references public.profiles(id)
    on delete set null,

  video_id uuid
    references public.videos(id)
    on delete set null,

  live_stream_id uuid,

  gift_id uuid not null
    references public.gifts(id)
    on delete restrict,

  quantity integer not null default 1
    check (quantity > 0),

  unit_price numeric(10,2) not null default 0,

  total_amount numeric(10,2) not null default 0,

  created_at timestamptz not null default now()
);


-- =========================================================
-- 15. UPDATED_AT FUNCTION
-- =========================================================

create or replace function public.update_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- =========================================================
-- 16. UPDATED_AT TRIGGERS
-- =========================================================

do $$
begin

  if not exists (
    select 1
    from pg_trigger
    where tgname = 'profiles_updated_at_trigger'
  ) then

    create trigger profiles_updated_at_trigger
    before update on public.profiles
    for each row
    execute function public.update_updated_at();

  end if;


  if not exists (
    select 1
    from pg_trigger
    where tgname = 'channels_updated_at_trigger'
  ) then

    create trigger channels_updated_at_trigger
    before update on public.channels
    for each row
    execute function public.update_updated_at();

  end if;


  if not exists (
    select 1
    from pg_trigger
    where tgname = 'videos_updated_at_trigger'
  ) then

    create trigger videos_updated_at_trigger
    before update on public.videos
    for each row
    execute function public.update_updated_at();

  end if;


  if not exists (
    select 1
    from pg_trigger
    where tgname = 'comments_updated_at_trigger'
  ) then

    create trigger comments_updated_at_trigger
    before update on public.comments
    for each row
    execute function public.update_updated_at();

  end if;


  if not exists (
    select 1
    from pg_trigger
    where tgname = 'playlists_updated_at_trigger'
  ) then

    create trigger playlists_updated_at_trigger
    before update on public.playlists
    for each row
    execute function public.update_updated_at();

  end if;

end;
$$;


-- =========================================================
-- 17. INDEXES
-- =========================================================

create index if not exists idx_videos_channel_id
on public.videos(channel_id);

create index if not exists idx_videos_owner_user_id
on public.videos(owner_user_id);

create index if not exists idx_videos_created_at
on public.videos(created_at desc);

create index if not exists idx_videos_published_at
on public.videos(published_at desc);

create index if not exists idx_videos_mux_upload_id
on public.videos(mux_upload_id)
where mux_upload_id is not null;

create index if not exists idx_comments_video_id
on public.comments(video_id);

create index if not exists idx_comments_parent_comment_id
on public.comments(parent_comment_id);

create index if not exists idx_subscriptions_channel_id
on public.subscriptions(channel_id);

create index if not exists idx_subscriptions_subscriber_user_id
on public.subscriptions(subscriber_user_id);

create index if not exists idx_notifications_recipient_user_id
on public.notifications(
  recipient_user_id,
  is_read,
  created_at desc
);

create index if not exists idx_video_likes_video_id
on public.video_likes(video_id);

create index if not exists idx_comment_reactions_comment_id
on public.comment_reactions(comment_id);


-- =========================================================
-- 18. ENABLE RLS
-- =========================================================

alter table public.profiles
enable row level security;

alter table public.channels
enable row level security;

alter table public.categories
enable row level security;

alter table public.videos
enable row level security;

alter table public.subscriptions
enable row level security;

alter table public.video_likes
enable row level security;

alter table public.comments
enable row level security;

alter table public.comment_reactions
enable row level security;

alter table public.notifications
enable row level security;

alter table public.playlists
enable row level security;

alter table public.playlist_videos
enable row level security;

alter table public.gifts
enable row level security;

alter table public.gift_transactions
enable row level security;


-- =========================================================
-- 19. PROFILES POLICIES
-- =========================================================

drop policy if exists "profiles_view_public"
on public.profiles;

create policy "profiles_view_public"
on public.profiles
for select
using (true);


drop policy if exists "profiles_update_own"
on public.profiles;

create policy "profiles_update_own"
on public.profiles
for update
using (auth.uid() = id)
with check (auth.uid() = id);


-- =========================================================
-- 20. CHANNEL POLICIES
-- =========================================================

drop policy if exists "channels_view_public"
on public.channels;

create policy "channels_view_public"
on public.channels
for select
using (true);


drop policy if exists "channels_update_own"
on public.channels;

create policy "channels_update_own"
on public.channels
for update
using (auth.uid() = owner_user_id)
with check (auth.uid() = owner_user_id);


-- =========================================================
-- 21. CATEGORY POLICIES
-- =========================================================

drop policy if exists "categories_view_public"
on public.categories;

create policy "categories_view_public"
on public.categories
for select
using (true);


-- =========================================================
-- 22. VIDEO POLICIES
-- =========================================================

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


drop policy if exists "videos_insert_own"
on public.videos;

create policy "videos_insert_own"
on public.videos
for insert
with check (
  auth.uid() = owner_user_id
);


drop policy if exists "videos_update_own"
on public.videos;

create policy "videos_update_own"
on public.videos
for update
using (
  auth.uid() = owner_user_id
)
with check (
  auth.uid() = owner_user_id
);


-- =========================================================
-- 23. SUBSCRIPTION POLICIES
-- =========================================================

drop policy if exists "subscriptions_manage_own"
on public.subscriptions;

create policy "subscriptions_manage_own"
on public.subscriptions
for all
using (
  auth.uid() = subscriber_user_id
)
with check (
  auth.uid() = subscriber_user_id
);


-- =========================================================
-- 24. VIDEO REACTION POLICIES
-- =========================================================

drop policy if exists "video_likes_manage_own"
on public.video_likes;

create policy "video_likes_manage_own"
on public.video_likes
for all
using (
  auth.uid() = user_id
)
with check (
  auth.uid() = user_id
);


-- =========================================================
-- 25. COMMENT POLICIES
-- =========================================================

drop policy if exists "comments_view_public"
on public.comments;

create policy "comments_view_public"
on public.comments
for select
using (
  deleted_at is null
);


drop policy if exists "comments_manage_own"
on public.comments;

create policy "comments_manage_own"
on public.comments
for all
using (
  auth.uid() = user_id
)
with check (
  auth.uid() = user_id
);


-- =========================================================
-- 26. COMMENT REACTION POLICIES
-- =========================================================

drop policy if exists "comment_reactions_manage_own"
on public.comment_reactions;

create policy "comment_reactions_manage_own"
on public.comment_reactions
for all
using (
  auth.uid() = user_id
)
with check (
  auth.uid() = user_id
);


-- =========================================================
-- 27. NOTIFICATION POLICIES
-- =========================================================

drop policy if exists "notifications_view_own"
on public.notifications;

create policy "notifications_view_own"
on public.notifications
for select
using (
  auth.uid() = recipient_user_id
);


drop policy if exists "notifications_insert_own"
on public.notifications;

create policy "notifications_insert_own"
on public.notifications
for insert
with check (
  auth.uid() = recipient_user_id
  or auth.uid() = actor_user_id
);


-- =========================================================
-- 28. PLAYLIST POLICIES
-- =========================================================

drop policy if exists "playlist_view_public_if_public"
on public.playlists;

create policy "playlist_view_public_if_public"
on public.playlists
for select
using (
  visibility = 'public'
  or auth.uid() = owner_user_id
);


drop policy if exists "playlists_manage_own"
on public.playlists;

create policy "playlists_manage_own"
on public.playlists
for all
using (
  auth.uid() = owner_user_id
)
with check (
  auth.uid() = owner_user_id
);


-- =========================================================
-- 29. PLAYLIST VIDEO POLICIES
-- =========================================================

drop policy if exists "playlist_videos_manage_own"
on public.playlist_videos;

create policy "playlist_videos_manage_own"
on public.playlist_videos
for all
using (
  exists (
    select 1
    from public.playlists p
    where p.id = playlist_videos.playlist_id
      and p.owner_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.playlists p
    where p.id = playlist_videos.playlist_id
      and p.owner_user_id = auth.uid()
  )
);


-- =========================================================
-- 30. GIFT POLICIES
-- =========================================================

drop policy if exists "gifts_view_active"
on public.gifts;

create policy "gifts_view_active"
on public.gifts
for select
using (
  active = true
);


-- =========================================================
-- 31. GIFT TRANSACTION POLICIES
-- =========================================================

drop policy if exists "gift_transactions_view_own"
on public.gift_transactions;

create policy "gift_transactions_view_own"
on public.gift_transactions
for select
using (
  auth.uid() = sender_user_id
  or auth.uid() = recipient_user_id
);


-- =========================================================
-- 32. PROFILE + CHANNEL AUTO CREATION
-- =========================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin

  insert into public.profiles (
    id,
    full_name,
    username
  )
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.email
    ),
    coalesce(
      new.raw_user_meta_data->>'username',
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;


  insert into public.channels (
    owner_user_id,
    name,
    handle
  )
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      split_part(new.email, '@', 1)
    ),
    coalesce(
      new.raw_user_meta_data->>'username',
      split_part(new.email, '@', 1)
    )
  )
  on conflict (owner_user_id) do nothing;


  return new;

end;
$$;


-- =========================================================
-- 33. AUTH USER TRIGGER
-- =========================================================

drop trigger if exists on_auth_user_created
on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute procedure public.handle_new_user();


-- =========================================================
-- 34. DEFAULT STAR CATEGORIES
-- =========================================================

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


-- =========================================================
-- 35. STORAGE BUCKET NOTES
-- =========================================================
-- The Mux upload migration creates the public thumbnails bucket and
-- owner-scoped upload policy. Other storage buckets are configured separately.
--
-- Create these in Supabase Storage:
--
-- avatars
-- channel-banners
--
-- Recommended:
--
-- avatars:
--   private
--
-- channel-banners:
--   private
--
-- Use paths:
--
-- avatars/{user_id}/filename
-- channel-banners/{user_id}/filename
-- thumbnails/{user_id}/filename (created by the Mux upload migration)
--
-- Storage policies should be configured separately
-- in Supabase Storage because storage.objects policies
-- depend on the project's storage configuration.

-- =========================================================
-- 36. CHANNEL SUBSCRIBER COUNTS
-- =========================================================

create or replace function public.update_channel_subscriber_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.channels
    set subscriber_count = subscriber_count + 1
    where id = new.channel_id;
    return new;
  end if;

  if tg_op = 'DELETE' then
    update public.channels
    set subscriber_count = greatest(subscriber_count - 1, 0)
    where id = old.channel_id;
    return old;
  end if;

  if old.channel_id is distinct from new.channel_id then
    update public.channels
    set subscriber_count = greatest(subscriber_count - 1, 0)
    where id = old.channel_id;

    update public.channels
    set subscriber_count = subscriber_count + 1
    where id = new.channel_id;
  end if;

  return new;
end;
$$;

revoke all on function public.update_channel_subscriber_count()
  from public, anon, authenticated;

drop trigger if exists subscriptions_update_channel_subscriber_count
  on public.subscriptions;
create trigger subscriptions_update_channel_subscriber_count
  after insert or update of channel_id or delete
  on public.subscriptions
  for each row
  execute function public.update_channel_subscriber_count();

update public.channels as channel
set subscriber_count = (
  select count(*)::integer
  from public.subscriptions as subscription
  where subscription.channel_id = channel.id
);

-- =========================================================
-- 37. VERIFICATION QUERIES
-- =========================================================
-- Run these separately after the main schema succeeds
-- if you want to verify the installation.
--
-- SELECT table_name
-- FROM information_schema.tables
-- WHERE table_schema = 'public'
-- ORDER BY table_name;
--
-- SELECT name
-- FROM storage.buckets
-- ORDER BY name;
--
-- SELECT schemaname, tablename, rowsecurity
-- FROM pg_tables
-- WHERE schemaname = 'public'
-- ORDER BY tablename;
--
-- =========================================================
-- END OF STAR SCHEMA
-- =========================================================
