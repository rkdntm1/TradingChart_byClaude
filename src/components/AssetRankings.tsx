import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import AnalysisDialog from './AnalysisDialog'

const TYPES = { stock: '주식', crypto: '코인', gold: '금', silver: '은' } as const
type Asset = { rank: number; ticker: string; name: string; kind: keyof typeof TYPES; market_cap_usd: number }
type Snapshot = { source_as_of: string; fetched_at: string; assets: Asset[] }
const FEATURED = [
  { id: 'bitcoin', name: '비트코인', ticker: 'BTC', mark: '₿' },
  { id: 'ethereum', name: '이더리움', ticker: 'ETH', mark: 'Ξ' },
] as const
type CoinMarketCap = {
  id: typeof FEATURED[number]['id']
  market_cap: number
  market_cap_rank: number | null
  last_updated: string
}
const featuredUrl = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum'

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
})
const fullUsd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
})
const date = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul',
})

function assetIcon(asset: Asset) {
  const ticker = asset.kind === 'gold' ? 'gc=f' : asset.kind === 'silver' ? 'si=f' : asset.ticker
  const directory = asset.kind === 'stock' ? 'companies' : asset.kind === 'crypto' ? 'cryptos' : 'commodities'
  return `https://assetmarketcap.com/static/icons/${directory}/${encodeURIComponent(ticker)}.png`
}

function featuredAsset(asset: Asset) {
  if (asset.kind !== 'crypto') return
  const symbol = asset.ticker.toUpperCase()
  if (symbol === 'BTC' || symbol === 'BTC-USD') return 'bitcoin'
  if (symbol === 'ETH' || symbol === 'ETH-USD') return 'ethereum'
}

export default function AssetRankings({ onClose }: { onClose: () => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null | undefined>()
  const [failed, setFailed] = useState(false)
  const [featured, setFeatured] = useState<CoinMarketCap[]>()
  useEffect(() => {
    const controller = new AbortController()
    void fetch(featuredUrl, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) })
      .then(async response => {
        if (!response.ok) throw new Error('CoinGecko request failed')
        const data: CoinMarketCap[] = await response.json()
        if (!controller.signal.aborted) setFeatured(data.filter(coin =>
          Number.isFinite(coin.market_cap) && coin.market_cap > 0 && Number.isFinite(Date.parse(coin.last_updated))))
      }).catch(() => { if (!controller.signal.aborted) setFeatured([]) })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    const db = supabase
    if (!db) { setFailed(true); return }
    const controller = new AbortController()
    let timer: number
    const refresh = async () => {
      try {
        const { data, error } = await db.from('chartview_asset_rankings')
          .select('source_as_of,fetched_at,assets').eq('id', 1)
          .abortSignal(AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
          .maybeSingle<Snapshot>()
        if (error && error.code !== 'PGRST205') throw error
        if (!controller.signal.aborted) { setSnapshot(data ?? null); setFailed(false) }
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 60000)
      }
    }
    void refresh()
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [])

  const loading = featured === undefined || (snapshot === undefined && !failed)
  return <AnalysisDialog title="자산 시총 순위" className="asset-rankings-dialog" closeText="×" onClose={onClose}>
    {loading ? <p role="status">자산 시총과 순위를 불러오는 중…</p> : <>
      <div className="asset-featured-grid" aria-label="비트코인과 이더리움 시가총액">
        {FEATURED.map(coin => {
          const quote = featured?.find(item => item.id === coin.id)
          const ranked = snapshot?.assets.find(asset => featuredAsset(asset) === coin.id)
          const coinRank = quote?.market_cap_rank
          const value = quote?.market_cap ?? ranked?.market_cap_usd
          const asOf = quote?.last_updated ?? (ranked ? snapshot?.source_as_of : undefined)
          return <section key={coin.id} className="asset-featured-card" data-featured={coin.id} aria-label={coin.name}>
            <div className="asset-featured-heading">
              <span className="asset-featured-mark" aria-hidden="true">{coin.mark}</span>
              <strong>{coin.name}</strong><small>{coin.ticker}</small>
              {typeof coinRank === 'number' && Number.isInteger(coinRank) && coinRank > 0 &&
                <span className="asset-featured-rank" title="CoinGecko 암호화폐 시가총액 순위">코인 {coinRank}위</span>}
            </div>
            <strong className="asset-featured-value" title={value === undefined ? undefined : fullUsd.format(value)}>
              {value !== undefined ? usd.format(value) : '시총 조회 불가'}
            </strong>
            {asOf && <time dateTime={asOf}>{date.format(new Date(asOf))} KST</time>}
            {snapshot && <small className="asset-featured-table-rank">
              {ranked ? `통합 표 ${ranked.rank}위` : '통합 표 집계 범위 밖'}
            </small>}
            {quote ? <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko</a>
              : ranked ? <a href="https://assetmarketcap.com/api-info" target="_blank" rel="noreferrer">AssetMarketCap</a> : null}
          </section>
        })}
      </div>
      {failed && <p role="status">{snapshot ? '새 데이터를 확인하지 못해 마지막 집계 결과를 표시합니다.' : '자산 순위를 불러오지 못했습니다.'}</p>}
      {!failed && snapshot === null && <p role="status">아직 집계된 자산 순위가 없습니다.</p>}
      {snapshot && <>
        <div className="asset-ranking-summary">
          <span>주식 · 코인 · 금 · 은 <strong>{snapshot.assets.length}개</strong></span>
          <time dateTime={snapshot.source_as_of} title={`마지막 수집 ${date.format(new Date(snapshot.fetched_at))} KST`}>
            데이터 기준 {date.format(new Date(snapshot.source_as_of))} KST
          </time>
        </div>
        <div className="asset-ranking-scroll" tabIndex={0} aria-label="자산 시총 순위 표">
          <table className="asset-ranking-table">
            <thead><tr><th scope="col">순위</th><th scope="col">자산</th><th scope="col">유형</th><th scope="col">시총 USD</th></tr></thead>
            <tbody>{snapshot.assets.map(asset => (
              <tr key={`${asset.kind}:${asset.ticker}`} data-featured={featuredAsset(asset)}>
                <td>{asset.rank}</td>
                <th scope="row">
                  <span className="asset-ranking-name">
                    <span className="asset-ranking-icon" data-kind={asset.kind} aria-hidden="true">
                      {asset.kind === 'gold' ? 'Au' : asset.kind === 'silver' ? 'Ag' : asset.ticker.slice(0, 2).toUpperCase()}
                      <img key={assetIcon(asset)} src={assetIcon(asset)} alt="" loading="lazy" decoding="async"
                        referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true }} />
                    </span>
                    <span><strong>{asset.name}</strong><small>{asset.ticker}</small></span>
                  </span>
                </th>
                <td><span className="asset-ranking-kind" data-kind={asset.kind}>{TYPES[asset.kind]}</span></td>
                <td title={fullUsd.format(asset.market_cap_usd)}>{usd.format(asset.market_cap_usd)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="asset-ranking-source">
          제공처 전체 상위 100개 중 해당 유형을 다시 정렬했습니다. 금·은 시총은 추정치입니다.
          {' '}<a href="https://assetmarketcap.com/api-info" target="_blank" rel="noreferrer">AssetMarketCap</a>
        </p>
      </>}
    </>}
  </AnalysisDialog>
}
