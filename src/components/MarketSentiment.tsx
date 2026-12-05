import { useEffect, useState } from 'react'
import { getJson } from '../lib/market/net'

const SOURCE = 'https://alternative.me/crypto/fear-and-greed-index/'
const CLASSIFICATIONS = new Map([
  ['Extreme Fear', { label: '극단적 공포', tone: 'fear' }],
  ['Fear', { label: '공포', tone: 'fear' }],
  ['Neutral', { label: '중립', tone: 'neutral' }],
  ['Greed', { label: '탐욕', tone: 'greed' }],
  ['Extreme Greed', { label: '극단적 탐욕', tone: 'greed' }],
])
const lastUpdated = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium' })

async function fetchSentiment() {
  const response = await getJson<{ data?: { value: string; value_classification: string; timestamp: string }[] }>(
    'https://api.alternative.me/fng/?limit=1', 2,
  )
  const reading = response?.data?.[0]
  if (!reading || typeof reading.value !== 'string' || !/^\d{1,3}$/.test(reading.value)) return null
  const score = Number(reading.value)
  const classification = CLASSIFICATIONS.get(reading.value_classification)
  const asOf = new Date(Number(reading.timestamp) * 1000)
  if (score > 100 || !classification || !Number.isFinite(asOf.getTime()) || asOf.getTime() <= 0) return null
  return { score, ...classification, date: lastUpdated.format(asOf) }
}

export default function MarketSentiment() {
  const [reading, setReading] = useState<Awaited<ReturnType<typeof fetchSentiment>>>()

  useEffect(() => {
    let cancelled = false
    const refresh = async () => {
      const next = await fetchSentiment().catch(() => null)
      if (!cancelled) setReading(next)
    }
    void refresh()
    const timer = window.setInterval(refresh, 30 * 60 * 1000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  return (
    <div className="market-badge market-sentiment" role="group" aria-label="코인 시장 공포·탐욕 지수"
      data-tone={reading?.tone} title={reading ? `코인 시장 공포·탐욕 지수 · ${reading.date} (한국시간)` : undefined}>
      <div className="sentiment-gauge" aria-hidden="true">
        {reading && <span className="sentiment-needle" style={{ transform: `rotate(${(reading.score - 50) * 1.8}deg)` }} />}
      </div>
      <div className="market-badge-content">
        <div className="market-badge-caption">
          <span>공포·탐욕</span>
          <a href={SOURCE} target="_blank" rel="noreferrer">Alternative.me</a>
        </div>
        {reading ? <span className="market-sentiment-value"><strong>{reading.score}</strong> {reading.label}</span>
          : <span className="market-badge-caption">{reading === undefined ? '조회 중' : '조회 불가'}</span>}
      </div>
    </div>
  )
}
