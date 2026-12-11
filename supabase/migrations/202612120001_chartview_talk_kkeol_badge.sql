begin;

create or replace function public.chartview_talk_badges(p_user_ids uuid[])
returns table (user_id uuid, badges text[])
language sql stable security definer set search_path = '' as $$
  with rankings as (
    select author_id, count(*) as posts, sum(like_count) as likes, min(created_at) as first_post,
      sum(char_length(body) - char_length(replace(body, '껄', ''))) as kkeol_count
    from public.chartview_talk_posts
    group by author_id
  ), winners as (
    select
      (select author_id from rankings where likes > 0 order by likes desc, first_post, author_id limit 1) as influencer,
      (select author_id from rankings order by posts desc, first_post, author_id limit 1) as activist,
      (select author_id from rankings where kkeol_count > 0 order by kkeol_count desc, first_post, author_id limit 1) as kkeol
  )
  select member.id,
    case
      when member.id = winners.influencer and member.id = winners.activist then array['influencer', 'activist']
      when member.id = winners.influencer then array['influencer']
      when member.id = winners.activist then array['activist']
      when member.created_at > now() - interval '168 hours' then array['newcomer']
      else array['beginner']
    end || case when member.id = winners.kkeol then array['kkeol'] else array[]::text[] end
  from auth.users as member
  cross join winners
  where (select auth.uid()) is not null and member.id = any(p_user_ids);
$$;

revoke all on function public.chartview_talk_badges(uuid[]) from public, anon, authenticated;
grant execute on function public.chartview_talk_badges(uuid[]) to authenticated;

commit;
