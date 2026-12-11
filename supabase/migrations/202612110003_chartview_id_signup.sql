begin;

create function public.chartview_before_password_signup(event jsonb)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  if event #>> '{user,app_metadata,provider}' = 'email'
    and coalesce(event #>> '{user,email}', '') collate "C" !~ '^[a-z0-9_]{3,24}@login[.]chartview[.]invalid$'
  then
    return jsonb_build_object('error', jsonb_build_object('http_code', 400, 'message', 'ChartView ID signup required'));
  end if;
  return public.chartview_before_user_created(event);
end;
$$;
revoke all on function public.chartview_before_password_signup(jsonb) from public, anon, authenticated;
grant execute on function public.chartview_before_password_signup(jsonb) to supabase_auth_admin;

create function public.chartview_confirm_id_signup() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.email is distinct from old.email and (
      old.email like '%@login.chartview.invalid' or new.email like '%@login.chartview.invalid'
    ) then raise exception 'ChartView login ID cannot change'; end if;
    return new;
  end if;

  if new.email like '%@login.chartview.invalid' then
    if new.email collate "C" !~ '^[a-z0-9_]{3,24}@login[.]chartview[.]invalid$'
      or new.raw_app_meta_data ->> 'provider' is distinct from 'email'
      or not exists (select 1 from public.chartview_email_signup_claims where user_id = new.id)
    then raise exception 'ChartView signup verification required'; end if;
    new.email_confirmed_at := now();
  end if;
  return new;
end;
$$;
revoke all on function public.chartview_confirm_id_signup() from public, anon, authenticated;

create trigger chartview_confirm_id_signup
  before insert or update of email on auth.users
  for each row execute function public.chartview_confirm_id_signup();

create or replace function public.chartview_sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chartview_profiles (user_id, account_name)
  values (new.id, case when new.email like '%@login.chartview.invalid' then split_part(new.email, '@', 1)
    else coalesce(nullif(new.email, ''), new.id::text) end)
  on conflict (user_id) do update set account_name = excluded.account_name;
  return new;
end;
$$;

commit;
