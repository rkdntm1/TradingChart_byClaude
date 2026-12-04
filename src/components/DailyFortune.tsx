import { useEffect, useState } from 'react'
import { dailyFortune } from '../lib/dailyFortune'
import AnalysisDialog from './AnalysisDialog'
import fortuneTiger from '../assets/fortune-tiger.png'

const KEY = 'chartview:daily-fortune-date'
let seenInPage = ''

export default function DailyFortune() {
  const [fortune, setFortune] = useState<ReturnType<typeof dailyFortune> | null>(null)
  const preview = new URLSearchParams(window.location.search).get('fortune') === 'preview'

  useEffect(() => {
    const today = dailyFortune()
    if (preview) {
      setFortune(today)
      return
    }
    if (seenInPage === today.date) return
    seenInPage = today.date
    try {
      if (localStorage.getItem(KEY) === today.date) return
      localStorage.setItem(KEY, today.date)
    } catch {
      // The card can still be dismissed when storage is unavailable.
    }
    setFortune(today)
  }, [preview])

  if (!fortune) return null
  return (
    <AnalysisDialog title="오늘의 재물운" onClose={() => setFortune(null)} className="fortune-dialog">
      <div className="fortune-card">
        <div className="fortune-card-heading">
          <div className="fortune-card-title">
            <span className="fortune-date">{fortune.date} · 한국시간</span>
            <span className="fortune-element" style={{ color: fortune.color }}>✦ {fortune.element}의 기운</span>
            <h3>{fortune.line}</h3>
          </div>
          <img className="fortune-tiger" src={fortuneTiger} width="96" height="96"
            alt="갓과 한복을 입고 복주머니를 안은 꼬마 호랑이" />
        </div>
        <p>{fortune.note}</p>
        <p className="fortune-charm">오늘의 행운 아이템 <b>{fortune.charm}</b></p>
      </div>
      <div className="fortune-footer">
        <small>오행에서 영감을 받은 재미용 운세예요.</small>
        <div className="fortune-actions">
          {preview && <button className="tb-btn" type="button"
            onClick={() => setFortune(dailyFortune(Date.now(), fortune.index))}>다른 운세 보기</button>}
          <button className="tb-btn on" type="button" onClick={() => setFortune(null)}>차트 보기</button>
        </div>
      </div>
    </AnalysisDialog>
  )
}
