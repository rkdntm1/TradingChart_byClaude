import type { Ticker } from '../lib/market/types'

const formatPremium = new Intl.NumberFormat('ko-KR', {
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero',
})
const basis = '김치 프리미엄 · 빗썸 원화 가격 ÷ (바이낸스 USDT 가격 × 빗썸 USDT 원화 가격) − 1'

function premiumRate(krw?: number, usdt?: number, krwPerUsdt?: number) {
  if (!krw || !usdt || !krwPerUsdt) return null
  if (![krw, usdt, krwPerUsdt].every((price) => Number.isFinite(price) && price > 0)) return null
  return krw / (usdt * krwPerUsdt) - 1
}

export default function KimchiPremium({ base, tickers }: { base: string; tickers: Record<string, Ticker> }) {
  const rate = premiumRate(
    tickers[`KRW-${base}`]?.trade_price,
    tickers[`${base}USDT`]?.trade_price,
    tickers['KRW-USDT']?.trade_price,
  )
  const value = rate === null ? '—' : formatPremium.format(rate)
  const tone = value.startsWith('+') ? 'up' : value.startsWith('-') ? 'down' : undefined

  return (
    <div className="market-badge market-badge-content" role="group" aria-label="김치 프리미엄"
      title={rate === null ? `${basis} · 비교 시세 없음` : basis}>
      <span className={tone ? `market-badge-caption ${tone}` : 'market-badge-caption'}>김프</span>
      <strong className={tone} aria-label={rate === null ? '비교 시세 없음' : undefined}>{value}</strong>
    </div>
  )
}
