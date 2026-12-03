create table if not exists public.watch_history (
  user_id uuid not null
    references auth.users(id)
    on delete cascade,
  video_id uuid not null
    references public.videos(id)
    on delete cascade,
  watched_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint watch_history_pkey primary key (user_id, video_id)
);

create index if not exists idx_watch_history_user_watched_at
  on public.watch_history (user_id, watched_at desc);

create index if not exists idx_watch_history_video_id
  on public.watch_history (video_id);

drop trigger if exists watch_history_updated_at_trigger
  on public.watch_history;
create trigger watch_history_updated_at_trigger
  before update on public.watch_history
  for each row
  execute function public.update_updated_at();

alter table public.watch_history enable row level security;

revoke all on table public.watch_history from public, anon, authenticated;
grant select, insert, update on table public.watch_history to authenticated;

drop policy if exists watch_history_select_own
  on public.watch_history;
create policy watch_history_select_own
  on public.watch_history
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists watch_history_insert_own
  on public.watch_history;
create policy watch_history_insert_own
  on public.watch_history
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists watch_history_update_own
  on public.watch_history;
create policy watch_history_update_own
  on public.watch_history
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
