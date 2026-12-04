import { useEffect, useState } from 'react'
import { dailyFortune } from '../lib/dailyFortune'
import AnalysisDialog from './AnalysisDialog'
import fortuneTiger from '../assets/fortune-tiger.png'
import fortuneRabbit from '../assets/fortune-rabbit.png'
import fortuneMagpie from '../assets/fortune-magpie.png'
import tigerMotion from '../assets/fortune-tiger-motion.png'
import rabbitMotion from '../assets/fortune-rabbit-motion.png'
import magpieMotion from '../assets/fortune-magpie-motion.png'

const KEY = 'chartview:daily-fortune-date'
const motions = ['wave', 'surprise', 'cry', 'laugh'] as const
const characters = [
  {
    name: '복돌이', image: fortuneTiger, sheet: tigerMotion, alt: '갓을 쓴 꼬마 호랑이',
    greetings: ['어흥! 복돌이가 왔소. 오늘의 복을 하나 풀어 보리다.', '어이쿠! 복주머니가 혼자 열렸구려. 무슨 글인지 함께 봅시다.', '훌쩍, 찬바람이 눈에 들어갔소. 그래도 복은 챙겨 왔지요.', '하하! 오늘도 만나니 반갑구려. 복돌이의 한마디를 들어 보시오.'],
    charm: '오늘 내가 고른 길한 물건이오',
  },
  {
    name: '달콩이', image: fortuneRabbit, sheet: rabbitMotion, alt: '보랏빛 한복을 입은 달토끼',
    greetings: ['안녕하세요. 달빛 아래 써 둔 오늘의 편지를 가져왔어요.', '어머, 편지가 벌써 왔네요! 제가 먼저 읽어드릴게요.', '훌쩍, 달님이 구름에 숨었어요. 그래도 당신 몫의 복은 따로 챙겼답니다.', '헤헤, 만나서 기뻐요. 달콩이가 골라 온 이야기도 들어봐 주세요.'],
    charm: '달빛에 비춰 골라 본 행운 아이템',
  },
  {
    name: '복까치', image: fortuneMagpie, sheet: magpieMotion, alt: '파란 한복을 입은 까치',
    greetings: ['까악! 복까치 소식통입니다. 오늘의 운세, 배달 왔습니다!', '까악?! 특보입니다! 방금 복주머니에서 쪽지 한 장이 나왔어요.', '까악… 바람에 쪽지를 놓칠 뻔했어요. 그래도 배달 성공입니다!', '까르륵! 복까치가 소식 하나 물고 왔습니다. 들어보실래요?'],
    charm: '복까치가 물어 온 오늘의 행운템',
  },
]
let seenInPage = ''

export default function DailyFortune() {
  const [fortune, setFortune] = useState<(ReturnType<typeof dailyFortune> & { characterIndex: number; motionIndex: number }) | null>(null)
  const [spriteReady, setSpriteReady] = useState(false)
  const preview = new URLSearchParams(window.location.search).get('fortune') === 'preview'

  useEffect(() => {
    const today = dailyFortune()
    if (!preview) {
      if (seenInPage === today.date) return
      seenInPage = today.date
      try {
        if (localStorage.getItem(KEY) === today.date) return
        localStorage.setItem(KEY, today.date)
      } catch {
        // The card can still be dismissed when storage is unavailable.
      }
    }
    setFortune({
      ...today,
      characterIndex: Math.floor(Math.random() * characters.length),
      motionIndex: Math.floor(Math.random() * motions.length),
    })
  }, [preview])

  if (!fortune) return null
  const character = characters[fortune.characterIndex]
  return (
    <AnalysisDialog title="오늘의 재물운" onClose={() => setFortune(null)} className="fortune-dialog" closeText="×">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;600;700&display=swap" />
      <div className="fortune-card">
        <div className="fortune-meta">
          <span className="fortune-element" style={{ color: fortune.color }}>✦ {fortune.element}의 기운</span>
        </div>
        <div className="fortune-speaker">
          <div className={`fortune-character ${spriteReady ? 'is-ready' : ''}`} role="img" aria-label={character.alt}
            data-motion={motions[fortune.motionIndex]}>
            <img className="fortune-idle" src={character.image} width="144" height="144" alt="" />
            <img className="fortune-sprite fortune-pose-a" src={character.sheet} width="704" height="352" alt=""
              style={{ left: `${fortune.motionIndex * -100}%` }} />
            <img className="fortune-sprite fortune-pose-b" src={character.sheet} width="704" height="352" alt=""
              style={{ left: `${fortune.motionIndex * -100}%` }} onLoad={() => setSpriteReady(true)} />
          </div>
          <div>
            <span className="fortune-name">{character.name}</span>
            <p>{character.greetings[fortune.motionIndex]}</p>
          </div>
        </div>
        <blockquote className="fortune-dialogue" aria-label={`${character.name}의 운세`} aria-live="polite">
          <h3>{fortune.line}</h3>
          <p>{fortune.note}</p>
          <p className="fortune-charm">{character.charm} · <b>{fortune.charm}</b></p>
        </blockquote>
      </div>
      <div className="fortune-footer">
        <small>오행에서 영감을 받은 재미용 운세예요.</small>
        <button className="tb-btn on" type="button" onClick={() => setFortune(null)}>차트 보기</button>
      </div>
    </AnalysisDialog>
  )
}
