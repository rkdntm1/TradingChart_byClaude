begin;

create table public.chartview_talk_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  avatar_path text unique check (
    avatar_path is null or avatar_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}[.](jpg|png|webp|gif)$')
  )
);

alter table public.chartview_talk_profiles enable row level security;
revoke all on public.chartview_talk_profiles from public, anon, authenticated;
grant select on public.chartview_talk_profiles to authenticated;

create policy "Members read Talk profiles" on public.chartview_talk_profiles
  for select to authenticated using ((select auth.uid()) is not null);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chartview-talk-avatars', 'chartview-talk-avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

create function public.chartview_save_talk_profile(p_handle text, p_change_avatar boolean, p_avatar_path text)
returns table (handle text, avatar_path text, previous_avatar_path text)
language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  old_avatar text;
  next_avatar text;
begin
  if member_id is null then
    raise exception 'Talk login required' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chartview-talk-profile:' || member_id::text, 0));
  select profile.avatar_path into old_avatar
  from public.chartview_talk_profiles as profile where profile.user_id = member_id;
  next_avatar := case when p_change_avatar then p_avatar_path else old_avatar end;

  if next_avatar is not null and (
    next_avatar !~ ('^' || member_id::text || '/[0-9a-f-]{36}[.](jpg|png|webp|gif)$')
    or not exists (select 1 from storage.objects where bucket_id = 'chartview-talk-avatars' and name = next_avatar)
  ) then
    raise exception 'Invalid Talk avatar' using errcode = '42501';
  end if;

  insert into public.chartview_talk_profiles as profile (user_id, handle, avatar_path)
  values (member_id, p_handle, next_avatar)
  on conflict (user_id) do update set handle = excluded.handle, avatar_path = excluded.avatar_path;

  return query select p_handle, next_avatar, old_avatar;
end;
$$;
revoke all on function public.chartview_save_talk_profile(text, boolean, text) from public, anon, authenticated;
grant execute on function public.chartview_save_talk_profile(text, boolean, text) to authenticated;

create policy "Members upload their own Talk avatars" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chartview-talk-avatars'
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}[.](jpg|png|webp|gif)$')
  );
create policy "Members read published Talk avatars and their own uploads" on storage.objects
  for select to authenticated using (
    bucket_id = 'chartview-talk-avatars' and (
      (storage.foldername(name))[1] = (select auth.uid())::text or
      exists (select 1 from public.chartview_talk_profiles as profile where profile.avatar_path = name)
    )
  );
create policy "Members clean up their unused Talk avatars" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chartview-talk-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.chartview_talk_profiles as profile where profile.avatar_path = name)
  );

commit;
