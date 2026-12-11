import { useEffect, useRef, useState } from 'react'
import { notificationPermission, requestNotificationPermission, type PriceAlert } from '../lib/alerts'
import { formatPrice, priceUnit, type Ticker } from '../lib/market'
import type { TalkMention } from '../lib/talk'

interface Props {
  mentions: TalkMention[]
  mentionsUnavailable: boolean
  onTalkMention: (mention: TalkMention) => void
  active: PriceAlert[]
  history: PriceAlert[]
  nameOf: (market: string) => string
  tickers: Record<string, Ticker>
  onRemove: (id: string) => void
  onClearHistory: () => void
  onOpenMarket: (market: string) => void
  onClose: () => void
}

const timeText = (ms: number) =>
  new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function AlertPanel(p: Props) {
  const [permission, setPermission] = useState(notificationPermission)
  const ref = useRef<HTMLDivElement>(null)
  const { onClose } = p

  // Close on outside click / Esc. (The parent remounts this panel per market via `key`.)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (ref.current && !ref.current.contains(t) && !t.closest('[data-alert-toggle]')) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div className="alert-panel" ref={ref} role="dialog" aria-label="알림">
      <div className="ap-head">
        <b>알림</b>
        <button className="ap-x" aria-label="닫기" onClick={p.onClose}>
          ✕
        </button>
      </div>

      {p.mentionsUnavailable && <section><p className="ap-empty" role="status">Talk 알림을 불러오지 못했습니다.</p></section>}
      {!p.mentionsUnavailable && !p.active.length && !p.history.length && !p.mentions.length && (
        <section><p className="ap-empty">알림이 없습니다.</p></section>
      )}
      {p.mentions.length > 0 && (
        <section>
          <h4>Talk 멘션</h4>
          <ul className="ap-list ap-mentions">
            {p.mentions.map(mention => (
              <li key={mention.id}>
                <button type="button" className="ap-item ap-mention-link" onClick={() => p.onTalkMention(mention)}>
                  <b>{mention.sender_handle ? `@${mention.sender_handle}` : 'Talk 회원'}</b>
                  {' · '}{mention.comment_id ? '댓글' : '게시글'}에서 멘션
                  <small className="ap-mention-preview" title={mention.body}>{mention.body.replace(/\s+/g, ' ')}</small>
                  <small>{timeText(Date.parse(mention.created_at))}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.active.length > 0 && <section>
        <h4>
          대기 중 <span className="ap-count">{p.active.length}</span>
        </h4>
        <ul className="ap-list">
          {p.active.map((a) => {
            const t = p.tickers[a.market]
            const gap = t ? ((a.price - t.trade_price) / t.trade_price) * 100 : null
            return (
              <li key={a.id} onClick={() => p.onOpenMarket(a.market)} title="이 종목 차트 보기">
                <span className={a.direction === 'above' ? 'up' : 'down'}>{a.direction === 'above' ? '▲' : '▼'}</span>
                <div className="ap-item">
                  <b>{p.nameOf(a.market)}</b> {formatPrice(a.price, a.market)}
                  {a.note && <small>{a.note}</small>}
                </div>
                <span className="ap-gap">{gap === null ? '' : `${gap >= 0 ? '+' : ''}${gap.toFixed(2)}%`}</span>
                <button
                  className="ap-x"
                  aria-label="알림 삭제"
                  onClick={(e) => {
                    e.stopPropagation()
                    p.onRemove(a.id)
                  }}
                >
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
        {permission === 'default' && <button type="button" className="tb-btn"
          onClick={async () => setPermission(await requestNotificationPermission())}>브라우저 알림 켜기</button>}
      </section>}

      {p.history.length > 0 && (
        <section>
          <h4>
            발생 기록
            <button className="ap-clear" onClick={p.onClearHistory}>
              지우기
            </button>
          </h4>
          <ul className="ap-list ap-history">
            {p.history.map((a) => (
              <li key={a.id} onClick={() => p.onOpenMarket(a.market)}>
                <span className={a.direction === 'above' ? 'up' : 'down'}>{a.direction === 'above' ? '▲' : '▼'}</span>
                <div className="ap-item">
                  <b>{p.nameOf(a.market)}</b> {formatPrice(a.price, a.market)}
                  <small>
                    {timeText(a.triggeredAt!)} · {formatPrice(a.triggeredPrice!, a.market)}{priceUnit(a.market)} 도달
                  </small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
