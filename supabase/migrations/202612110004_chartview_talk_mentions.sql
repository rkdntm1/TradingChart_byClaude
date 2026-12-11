begin;

create table public.chartview_talk_mentions (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  post_id bigint not null references public.chartview_talk_posts(id) on delete cascade,
  comment_id bigint references public.chartview_talk_comments(id) on delete cascade,
  sender_handle text,
  body text not null,
  created_at timestamptz not null default now(),
  unique nulls not distinct (post_id, comment_id, recipient_id)
);
create index chartview_talk_mentions_recipient_idx
  on public.chartview_talk_mentions (recipient_id, id desc);
create index chartview_talk_mentions_comment_idx on public.chartview_talk_mentions (comment_id);
alter table public.chartview_talk_mentions enable row level security;
revoke all on public.chartview_talk_mentions from public, anon, authenticated;
grant select on public.chartview_talk_mentions to authenticated;
create policy "Recipients read their Talk mentions" on public.chartview_talk_mentions
  for select to authenticated using (recipient_id = (select auth.uid()));

create function public.chartview_sync_talk_mentions()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  source_post bigint := new.id;
  source_comment bigint;
  recipients uuid[];
begin
  if tg_table_name = 'chartview_talk_comments' then
    source_post := new.post_id;
    source_comment := new.id;
  end if;
  select array(
    select distinct profile.user_id
    from pg_catalog.regexp_matches(
      lower(normalize(new.body)),
      '(?<![[:alnum:]_+.@-])@([a-z0-9_가-힣ㄱ-ㅎㅏ-ㅣ]{3,20})(?![[:alnum:]_])',
      'g'
    ) as mention(parts)
    join public.chartview_talk_profiles as profile on profile.handle = mention.parts[1]
    where profile.user_id <> new.author_id
  ) into recipients;

  delete from public.chartview_talk_mentions as notification
  where notification.post_id = source_post
    and notification.comment_id is not distinct from source_comment
    and not (notification.recipient_id = any(recipients));

  insert into public.chartview_talk_mentions as notification
    (recipient_id, post_id, comment_id, sender_handle, body)
  select recipient, source_post, source_comment,
    (select handle from public.chartview_talk_profiles where user_id = new.author_id), new.body
  from pg_catalog.unnest(recipients) as recipients(recipient)
  on conflict (post_id, comment_id, recipient_id) do update set body = excluded.body
  where notification.body is distinct from excluded.body;
  return new;
end;
$$;
revoke all on function public.chartview_sync_talk_mentions() from public, anon, authenticated;

create trigger chartview_sync_post_mentions
  after insert or update of body on public.chartview_talk_posts
  for each row execute function public.chartview_sync_talk_mentions();
create trigger chartview_sync_comment_mentions
  after insert or update of body on public.chartview_talk_comments
  for each row execute function public.chartview_sync_talk_mentions();

commit;
