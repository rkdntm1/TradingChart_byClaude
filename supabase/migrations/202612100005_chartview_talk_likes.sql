begin;

alter table public.chartview_talk_posts
  add column like_count integer not null default 0 check (like_count >= 0);

create table public.chartview_talk_likes (
  post_id bigint not null references public.chartview_talk_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (post_id, user_id)
);

alter table public.chartview_talk_likes enable row level security;
revoke all on public.chartview_talk_likes from public, anon, authenticated;
grant select, delete on public.chartview_talk_likes to authenticated;
grant insert (post_id) on public.chartview_talk_likes to authenticated;

create policy "Members read their own Talk likes" on public.chartview_talk_likes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Members add their own Talk likes" on public.chartview_talk_likes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Members remove their own Talk likes" on public.chartview_talk_likes
  for delete to authenticated using ((select auth.uid()) = user_id);

create index chartview_talk_likes_user_idx on public.chartview_talk_likes (user_id);
create index chartview_talk_post_ranking_idx on public.chartview_talk_posts (like_count desc, created_at desc, id desc)
  where like_count > 0;
create index chartview_talk_post_latest_idx on public.chartview_talk_posts (created_at desc, id desc);

create function public.chartview_update_talk_like_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.chartview_talk_posts set like_count = like_count + 1 where id = new.post_id;
    return new;
  end if;
  update public.chartview_talk_posts set like_count = like_count - 1 where id = old.post_id;
  return old;
end;
$$;

revoke all on function public.chartview_update_talk_like_count() from public, anon, authenticated;
create trigger chartview_update_talk_like_count
  after insert or delete on public.chartview_talk_likes
  for each row execute function public.chartview_update_talk_like_count();

create function public.chartview_set_talk_like(p_post_id bigint, p_liked boolean)
returns table (like_count integer, liked boolean)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_liked then
    insert into public.chartview_talk_likes (post_id) values (p_post_id)
    on conflict do nothing;
  else
    delete from public.chartview_talk_likes
    where post_id = p_post_id and user_id = (select auth.uid());
  end if;
  return query select post.like_count, exists (
    select 1 from public.chartview_talk_likes as reaction
    where reaction.post_id = post.id and reaction.user_id = (select auth.uid())
  )
  from public.chartview_talk_posts as post where post.id = p_post_id;
end;
$$;

create function public.chartview_talk_feed(p_before bigint default null)
returns table (
  id bigint, author_id uuid, body text, image_path text, created_at timestamptz,
  like_count integer, liked boolean, pinned boolean
)
language sql stable security invoker set search_path = '' as $$
  with pinned_post as (
    select post.* from public.chartview_talk_posts as post
    where p_before is null and post.like_count > 0
    order by post.like_count desc, post.created_at desc, post.id desc
    limit 1
  ),
  recent_posts as (
    select post.* from public.chartview_talk_posts as post
    where p_before is null or (post.created_at, post.id) < (
      select previous.created_at, previous.id from public.chartview_talk_posts as previous where previous.id = p_before
    )
    order by post.created_at desc, post.id desc
    limit 12
  ),
  feed as (
    select pinned_post.*, true as pinned from pinned_post
    union all
    select recent_posts.*, false as pinned from recent_posts
  )
  select feed.id, feed.author_id, feed.body, feed.image_path, feed.created_at,
    feed.like_count, exists (
      select 1 from public.chartview_talk_likes as reaction
      where reaction.post_id = feed.id and reaction.user_id = (select auth.uid())
    ), feed.pinned
  from feed
  order by feed.pinned desc, feed.created_at desc, feed.id desc;
$$;

revoke all on function public.chartview_set_talk_like(bigint, boolean), public.chartview_talk_feed(bigint) from public, anon, authenticated;
grant execute on function public.chartview_set_talk_like(bigint, boolean), public.chartview_talk_feed(bigint) to authenticated;

commit;
