import { useEffect, useState } from 'react'
import { dailyFortune } from '../lib/dailyFortune'
import AnalysisDialog from './AnalysisDialog'
import fortuneTiger from '../assets/fortune-tiger.png'
import fortuneRabbit from '../assets/fortune-rabbit.png'
import fortuneMagpie from '../assets/fortune-magpie.png'

const KEY = 'chartview:daily-fortune-date'
const characters = [
  { name: '복돌이', image: fortuneTiger, alt: '갓을 쓴 꼬마 호랑이', greeting: '복주머니를 열어 봤더니 이런 말이 나왔어요.' },
  { name: '달콩이', image: fortuneRabbit, alt: '보라빛 한복을 입은 달토끼', greeting: '어젯밤 달빛 아래에서 읽은 이야기를 들려드릴게요.' },
  { name: '복까치', image: fortuneMagpie, alt: '파란 한복을 입은 까치', greeting: '까악! 오늘의 복을 한 아름 안고 왔어요.' },
]
let seenInPage = ''

export default function DailyFortune() {
  const [fortune, setFortune] = useState<(ReturnType<typeof dailyFortune> & { characterIndex: number }) | null>(null)
  const preview = new URLSearchParams(window.location.search).get('fortune') === 'preview'

  useEffect(() => {
    const reading = dailyFortune()
    const today = { ...reading, characterIndex: reading.index % characters.length }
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
  const character = characters[fortune.characterIndex]
  return (
    <AnalysisDialog title="오늘의 재물운" onClose={() => setFortune(null)} className="fortune-dialog">
      <div className="fortune-card">
        <div className="fortune-meta">
          <span className="fortune-date">{fortune.date} · 한국시간</span>
          <span className="fortune-element" style={{ color: fortune.color }}>✦ {fortune.element}의 기운</span>
        </div>
        <div className="fortune-speaker">
          <img key={character.name} className="fortune-character" src={character.image} width="96" height="96" alt={character.alt} />
          <div>
            <span className="fortune-name">{character.name}</span>
            <p>{character.greeting}</p>
          </div>
        </div>
        <blockquote className="fortune-dialogue" aria-label={`${character.name}의 운세`} aria-live="polite">
          <h3>{fortune.line}</h3>
          <p>{fortune.note}</p>
          <p className="fortune-charm">제가 고른 오늘의 행운 아이템은 <b>{fortune.charm}</b>!</p>
        </blockquote>
      </div>
      <div className="fortune-footer">
        <small>오행에서 영감을 받은 재미용 운세예요.</small>
        <div className="fortune-actions">
          {preview && <button className="tb-btn" type="button" onClick={() => {
            const next = dailyFortune(Date.now(), fortune.index)
            const offset = 1 + Math.floor(Math.random() * (characters.length - 1))
            setFortune({ ...next, characterIndex: (fortune.characterIndex + offset) % characters.length })
          }}>다른 운세 보기</button>}
          <button className="tb-btn on" type="button" onClick={() => setFortune(null)}>차트 보기</button>
        </div>
      </div>
    </AnalysisDialog>
  )
}
