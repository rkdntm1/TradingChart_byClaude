begin;

create table public.chartview_email_signup_claims (
  user_id uuid primary key,
  ip_hash bytea not null unique,
  browser_id uuid not null unique,
  reserved_until timestamptz not null default now() + interval '10 minutes'
);
alter table public.chartview_email_signup_claims enable row level security;
revoke all on public.chartview_email_signup_claims from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant select, insert, delete on public.chartview_email_signup_claims to supabase_auth_admin;
create policy "Auth manages ChartView email signup claims" on public.chartview_email_signup_claims
  for all to supabase_auth_admin using (true) with check (true);

create function public.chartview_before_user_created(event jsonb)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  signup_ip inet;
  signup_ip_hash bytea;
  signup_browser uuid;
  signup_user uuid;
begin
  if event #>> '{user,app_metadata,provider}' is distinct from 'email' then
    return '{}'::jsonb;
  end if;
  begin
    signup_ip := nullif(event #>> '{metadata,ip_address}', '')::inet;
    signup_browser := nullif(event #>> '{user,user_metadata,chartview_signup_browser}', '')::uuid;
    signup_user := (event #>> '{user,id}')::uuid;
  exception when invalid_text_representation then
    return jsonb_build_object('error', jsonb_build_object('http_code', 400, 'message', 'ChartView signup verification required'));
  end;
  if signup_ip is null or signup_browser is null or signup_user is null then
    return jsonb_build_object('error', jsonb_build_object('http_code', 400, 'message', 'ChartView signup verification required'));
  end if;
  signup_ip_hash := sha256(convert_to(host(signup_ip), 'UTF8'));

  delete from public.chartview_email_signup_claims as claim
  where (claim.ip_hash = signup_ip_hash or claim.browser_id = signup_browser)
    and claim.reserved_until < now()
    and not exists (select 1 from auth.users as existing where existing.id = claim.user_id);

  insert into public.chartview_email_signup_claims (user_id, ip_hash, browser_id)
  values (signup_user, signup_ip_hash, signup_browser)
  on conflict do nothing;
  if not found then
    return jsonb_build_object('error', jsonb_build_object('http_code', 409, 'message', 'ChartView signup limit reached'));
  end if;
  return '{}'::jsonb;
end;
$$;

revoke all on function public.chartview_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.chartview_before_user_created(jsonb) to supabase_auth_admin;

commit;
