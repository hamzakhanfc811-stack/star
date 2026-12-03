insert into public.profiles (id, full_name)
select
  u.id,
  coalesce(
    nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(u.email), '')
  )
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;

insert into public.channels (owner_user_id, name)
select
  p.id,
  coalesce(nullif(btrim(p.full_name), ''), 'STAR Creator')
from public.profiles p
left join public.channels c on c.owner_user_id = p.id
where c.id is null
on conflict (owner_user_id) do nothing;
