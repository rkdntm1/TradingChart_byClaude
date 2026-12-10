create table public.chartview_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_name text not null,
  role text not null default 'member' check (role in ('member', 'admin')),
  gender text check (gender in ('female', 'male')),
  birth_date date check (birth_date >= date '1900-01-01' and birth_date <= (now() at time zone 'Asia/Seoul')::date),
  birth_time time without time zone check (birth_time < time '24:00'),
  check ((gender is null) = (birth_date is null)),
  check ((birth_date is null) = (birth_time is null))
);

alter table public.chartview_profiles enable row level security;
revoke all on public.chartview_profiles from public, anon, authenticated;
grant select, update (gender, birth_date, birth_time) on public.chartview_profiles to authenticated;
create policy "Read own profile" on public.chartview_profiles for select
  to authenticated using ((select auth.uid()) = user_id);
create policy "Update own birth details" on public.chartview_profiles for update
  to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.chartview_sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chartview_profiles (user_id, account_name)
  values (new.id, coalesce(nullif(new.email, ''), new.id::text))
  on conflict (user_id) do update set account_name = excluded.account_name;
  return new;
end;
$$;
revoke all on function public.chartview_sync_profile() from public, anon, authenticated;

create trigger chartview_sync_profile
  after insert or update of email on auth.users
  for each row execute function public.chartview_sync_profile();

insert into public.chartview_profiles (user_id, account_name)
select id, coalesce(nullif(email, ''), id::text) from auth.users
on conflict (user_id) do nothing;

create function public.chartview_drawing_count(setting text) returns integer
language plpgsql immutable strict set search_path = '' as $$
declare payload jsonb;
begin
  payload := setting::jsonb;
  if jsonb_typeof(payload) = 'array' then return jsonb_array_length(payload); end if;
  return 0;
exception when invalid_text_representation then
  return 0;
end;
$$;

create function public.chartview_check_drawing_quota() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  previous_count integer := 0;
  next_count integer;
  total_count bigint;
begin
  if new.setting_key not like 'chartview:drawings:%' then return new; end if;
  if tg_op = 'UPDATE' then
    if old.user_id <> new.user_id or old.setting_key <> new.setting_key then
      raise exception 'Drawing ownership and market cannot change';
    end if;
    previous_count := public.chartview_drawing_count(old.value);
  end if;
  next_count := public.chartview_drawing_count(new.value);
  if next_count <= previous_count then return new; end if;

  -- Serialize growth across markets for the same account.
  perform pg_advisory_xact_lock(hashtextextended('chartview:drawings:' || new.user_id::text, 0));
  if exists (select 1 from public.chartview_profiles where user_id = new.user_id and role = 'admin') then
    return new;
  end if;
  select coalesce(sum(public.chartview_drawing_count(value)), 0) into total_count
  from public.chartview_preferences
  where user_id = new.user_id and setting_key like 'chartview:drawings:%';
  if total_count > 20 then
    raise exception using errcode = 'P0001', message = 'chartview_drawing_limit';
  end if;
  return new;
end;
$$;
revoke all on function public.chartview_check_drawing_quota() from public, anon, authenticated;

create trigger chartview_check_drawing_quota
  after insert or update on public.chartview_preferences
  for each row execute function public.chartview_check_drawing_quota();
