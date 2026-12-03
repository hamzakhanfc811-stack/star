alter table public.videos
  add column if not exists is_short boolean not null default false;

create index if not exists idx_videos_is_short
  on public.videos (is_short);
