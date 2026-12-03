alter table public.videos
  add column if not exists is_short boolean;

alter table public.videos
  alter column is_short set default false;
