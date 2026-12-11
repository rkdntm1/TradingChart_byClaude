begin;

alter table public.chartview_talk_posts
  drop constraint chartview_talk_posts_body_check,
  add constraint chartview_talk_posts_body_check check (char_length(body) <= 500);

commit;
