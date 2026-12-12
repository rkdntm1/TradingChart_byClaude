begin;

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;
create extension if not exists supabase_vault with schema vault;

create schema if not exists chartview_private;
revoke all on schema chartview_private from public, anon, authenticated;

create table public.chartview_asset_rankings (
  id integer primary key check (id = 1),
  source_as_of timestamptz not null,
  fetched_at timestamptz not null default now(),
  assets jsonb not null check (
    jsonb_typeof(assets) = 'array' and jsonb_array_length(assets) between 1 and 100
  )
);
alter table public.chartview_asset_rankings enable row level security;
revoke all on public.chartview_asset_rankings from public, anon, authenticated;
grant select on public.chartview_asset_rankings to anon, authenticated;
create policy "Read the latest asset ranking" on public.chartview_asset_rankings
  for select to anon, authenticated using (true);

create function chartview_private.refresh_asset_rankings()
returns void language plpgsql set search_path = '' as $$
declare
  api_key text;
  response extensions.http_response;
  payload jsonb;
  as_of timestamptz;
  snapshot jsonb;
begin
  if not pg_try_advisory_xact_lock(712104, 1) then return; end if;

  select decrypted_secret into api_key
  from vault.decrypted_secrets where name = 'chartview_assetmarketcap_api_key';
  if nullif(btrim(api_key), '') is null then return; end if;

  perform set_config('http.curlopt_timeout_msec', '12000', true);
  select * into response
  from extensions.http(row(
    'GET', 'https://assetmarketcap.com/API/daily',
    array[extensions.http_header('X-API-Key', api_key)], null, null
  )::extensions.http_request);
  if response.status is distinct from 200 then
    raise exception 'AssetMarketCap returned status %', response.status;
  end if;

  payload := response.content::jsonb;
  as_of := (payload #>> '{metadata,asOf}')::timestamptz;
  if as_of is null or jsonb_typeof(payload -> 'data') is distinct from 'array' then
    raise exception 'AssetMarketCap returned an invalid snapshot';
  end if;

  with rows as (
    select value ->> 'Ticker' as ticker, value ->> 'Name' as name,
      case
        when lower(value ->> 'AssetType') in ('company', 'stock') then 'stock'
        when lower(value ->> 'AssetType') in ('crypto', 'cryptocurrency') then 'crypto'
        when upper(value ->> 'Ticker') in ('GC=F', 'XAUUSD', 'XAUUSD=X') or
          (lower(value ->> 'AssetType') = 'commodity' and lower(value ->> 'Name') = 'gold') then 'gold'
        when upper(value ->> 'Ticker') in ('SI=F', 'XAGUSD', 'XAGUSD=X') or
          (lower(value ->> 'AssetType') = 'commodity' and lower(value ->> 'Name') = 'silver') then 'silver'
      end as kind,
      case when jsonb_typeof(value -> 'MarketCap') = 'number'
        then (value ->> 'MarketCap')::numeric end as market_cap_usd
    from jsonb_array_elements(payload -> 'data')
  ), ranked as (
    select row_number() over (order by market_cap_usd desc, ticker) as rank,
      ticker, name, kind, market_cap_usd
    from rows
    where kind is not null and market_cap_usd > 0 and nullif(ticker, '') is not null and nullif(name, '') is not null
    order by market_cap_usd desc, ticker
    limit 100
  )
  select jsonb_agg(to_jsonb(ranked) order by rank) into snapshot from ranked;
  if snapshot is null then raise exception 'No eligible assets in AssetMarketCap response'; end if;

  insert into public.chartview_asset_rankings as current (id, source_as_of, assets)
  values (1, as_of, snapshot)
  on conflict (id) do update
  set source_as_of = excluded.source_as_of, fetched_at = now(), assets = excluded.assets
  where excluded.source_as_of >= current.source_as_of;
end;
$$;
revoke all on function chartview_private.refresh_asset_rankings() from public, anon, authenticated;

-- UTC. In a 31-day month there are at most 744 + 23 * 8 = 928 requests.
select cron.schedule('chartview-asset-rankings-hourly', '0 * * * *',
  'select chartview_private.refresh_asset_rankings()');
select cron.schedule('chartview-asset-rankings-us-hours', '30 13-20 * * 1-5',
  'select chartview_private.refresh_asset_rankings()');

commit;
