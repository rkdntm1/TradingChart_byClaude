begin;

lock table public.chartview_talk_comments in share row exclusive mode;
alter table public.chartview_talk_posts
  add column comment_count integer not null default 0 check (comment_count >= 0);

update public.chartview_talk_posts as post set comment_count = totals.total
from (
  select post_id, count(*)::integer as total
  from public.chartview_talk_comments group by post_id
) as totals where post.id = totals.post_id;

grant update (body, image_path), delete on public.chartview_talk_posts to authenticated;
grant update (body), delete on public.chartview_talk_comments to authenticated;

create policy "Members edit their own Talk posts" on public.chartview_talk_posts
  for update to authenticated using ((select auth.uid()) = author_id)
  with check (
    (select auth.uid()) = author_id and (image_path is null or public.chartview_talk_has_upload(image_path))
  );
create policy "Members delete their own Talk posts" on public.chartview_talk_posts
  for delete to authenticated using ((select auth.uid()) = author_id);
create policy "Members edit their own Talk comments" on public.chartview_talk_comments
  for update to authenticated using ((select auth.uid()) = author_id) with check ((select auth.uid()) = author_id);
create policy "Members delete their own Talk comments" on public.chartview_talk_comments
  for delete to authenticated using ((select auth.uid()) = author_id);

create function public.chartview_update_talk_comment_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.chartview_talk_posts set comment_count = comment_count + 1 where id = new.post_id;
    return new;
  end if;
  update public.chartview_talk_posts set comment_count = comment_count - 1 where id = old.post_id;
  return old;
end;
$$;
revoke all on function public.chartview_update_talk_comment_count() from public, anon, authenticated;
create trigger chartview_update_talk_comment_count
  after insert or delete on public.chartview_talk_comments
  for each row execute function public.chartview_update_talk_comment_count();

create function public.chartview_edit_talk_post(p_id bigint, p_body text, p_change_image boolean, p_image_path text)
returns table (body text, image_path text, previous_image_path text)
language plpgsql security invoker set search_path = '' as $$
declare
  old_path text;
begin
  select post.image_path into strict old_path
  from public.chartview_talk_posts as post
  where post.id = p_id and post.author_id = (select auth.uid())
  for update;

  return query update public.chartview_talk_posts as post
  set body = p_body, image_path = case when p_change_image then p_image_path else old_path end
  where post.id = p_id
  returning post.body, post.image_path, old_path;
end;
$$;

drop function public.chartview_talk_feed(bigint);
create function public.chartview_talk_feed(p_before bigint default null, p_visible_ids bigint[] default null)
returns table (
  id bigint, author_id uuid, body text, image_path text, created_at timestamptz,
  like_count integer, comment_count integer, liked boolean, pinned boolean, recent boolean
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
    select pinned_post.*, true as pinned, false as recent from pinned_post
    union all
    select recent_posts.*, false, true from recent_posts
    union all
    select post.*, false, false from public.chartview_talk_posts as post
    where post.id = any(p_visible_ids) and not exists (select 1 from recent_posts where recent_posts.id = post.id)
  )
  select feed.id, feed.author_id, feed.body, feed.image_path, feed.created_at, feed.like_count, feed.comment_count,
    exists (
      select 1 from public.chartview_talk_likes as reaction
      where reaction.post_id = feed.id and reaction.user_id = (select auth.uid())
    ), feed.pinned, feed.recent
  from feed
  order by feed.pinned desc, feed.recent desc, feed.created_at desc, feed.id desc;
$$;

revoke all on function public.chartview_edit_talk_post(bigint, text, boolean, text),
  public.chartview_talk_feed(bigint, bigint[]) from public, anon, authenticated;
grant execute on function public.chartview_edit_talk_post(bigint, text, boolean, text),
  public.chartview_talk_feed(bigint, bigint[]) to authenticated;

commit;
