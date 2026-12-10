begin;

alter table public.chartview_talk_profiles
  drop constraint chartview_talk_profiles_handle_check,
  add constraint chartview_talk_profiles_handle_check check (
    handle collate "C" ~ '^[a-z0-9_가-힣ㄱ-ㅎㅏ-ㅣ]{3,20}$' and handle is NFC normalized
  );

commit;
