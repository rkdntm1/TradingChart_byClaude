create table public.chartview_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  setting_key text not null,
  value text not null,
  primary key (user_id, setting_key),
  check (setting_key in (
    'chartview:favorites', 'chartview:indicators', 'chartview:indicator-params', 'chartview:swings',
    'chartview:show-drawings', 'chartview:preview-buy-zones', 'chartview:preview-sell-zones', 'chartview:rsi-shading'
  ) or setting_key ~ '^chartview:drawings:[A-Za-z0-9._-]{1,64}$'),
  check (octet_length(value) <= 1048576)
);

alter table public.chartview_preferences enable row level security;
revoke all on public.chartview_preferences from public, anon, authenticated;
grant select, insert, update on public.chartview_preferences to authenticated;

create policy "Read own chart preferences" on public.chartview_preferences for select
  to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own chart preferences" on public.chartview_preferences for insert
  to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own chart preferences" on public.chartview_preferences for update
  to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
