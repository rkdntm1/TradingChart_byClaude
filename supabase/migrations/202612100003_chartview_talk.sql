begin;

create table public.chartview_talk_posts (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 100),
  image_path text unique,
  created_at timestamptz not null default now(),
  check (body ~ '[^[:space:]]' or image_path is not null),
  check (image_path is null or image_path ~ ('^' || author_id::text || '/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'))
);

create table public.chartview_talk_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.chartview_talk_posts(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) <= 500 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);

create index chartview_talk_comments_post_id_idx on public.chartview_talk_comments (post_id, id desc);
create index chartview_talk_posts_author_idx on public.chartview_talk_posts (author_id);
create index chartview_talk_comments_author_idx on public.chartview_talk_comments (author_id);

alter table public.chartview_talk_posts enable row level security;
alter table public.chartview_talk_comments enable row level security;
revoke all on public.chartview_talk_posts, public.chartview_talk_comments from public, anon, authenticated;
grant select on public.chartview_talk_posts, public.chartview_talk_comments to authenticated;
grant insert (body, image_path) on public.chartview_talk_posts to authenticated;
grant insert (post_id, body) on public.chartview_talk_comments to authenticated;

create policy "Members read Talk posts" on public.chartview_talk_posts
  for select to authenticated using ((select auth.uid()) is not null);
create policy "Members read Talk comments" on public.chartview_talk_comments
  for select to authenticated using ((select auth.uid()) is not null);
create policy "Members add their own Talk comments" on public.chartview_talk_comments
  for insert to authenticated with check ((select auth.uid()) = author_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chartview-talk', 'chartview-talk', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

-- Read Storage metadata here so post insertion does not recurse through the photo read policy.
create function public.chartview_talk_has_upload(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (storage.foldername(path))[1] = (select auth.uid())::text
    and exists (select 1 from storage.objects where bucket_id = 'chartview-talk' and name = path);
$$;
revoke all on function public.chartview_talk_has_upload(text) from public, anon, authenticated;
grant execute on function public.chartview_talk_has_upload(text) to authenticated;

create policy "Members add their own Talk posts" on public.chartview_talk_posts
  for insert to authenticated with check (
    (select auth.uid()) = author_id and (image_path is null or public.chartview_talk_has_upload(image_path))
  );

create policy "Members upload Talk photos in their own folder" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chartview-talk'
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}[.](jpg|png|webp|gif)$')
  );
create policy "Members read posted Talk photos and their own uploads" on storage.objects
  for select to authenticated using (
    bucket_id = 'chartview-talk' and (
      (storage.foldername(name))[1] = (select auth.uid())::text or
      exists (select 1 from public.chartview_talk_posts as post where post.image_path = name)
    )
  );
create policy "Members clean up their unattached Talk photos" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chartview-talk'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.chartview_talk_posts as post where post.image_path = name)
  );

commit;
