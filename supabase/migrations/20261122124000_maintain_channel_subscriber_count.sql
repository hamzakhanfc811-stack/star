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
