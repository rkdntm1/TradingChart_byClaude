import { useEffect, useRef, useState } from 'react'
import { dailyFortune, previewFortune } from '../lib/dailyFortune'
import AnalysisDialog from './AnalysisDialog'
import fortuneTiger from '../assets/fortune-tiger.png'
import fortuneRabbit from '../assets/fortune-rabbit.png'
import fortuneMagpie from '../assets/fortune-magpie.png'
import tigerMotion from '../assets/fortune-tiger-motion.png'
import rabbitMotion from '../assets/fortune-rabbit-motion.png'
import magpieMotion from '../assets/fortune-magpie-motion.png'

const KEY = 'chartview:daily-fortune-date'
const PREVIEW_KEY = 'chartview:fortune-preview-reading'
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
  const [entered, setEntered] = useState(false)
  const [motionPaused, setMotionPaused] = useState(false)
  const avatarRef = useRef<HTMLDivElement>(null)
  const previewOpened = useRef(false)
  const preview = new URLSearchParams(window.location.search).get('fortune') === 'preview'

  useEffect(() => {
    let today: ReturnType<typeof dailyFortune>
    if (preview) {
      if (previewOpened.current) return
      previewOpened.current = true
      let previous = NaN
      try {
        previous = Number(sessionStorage.getItem(PREVIEW_KEY) ?? NaN)
      } catch { /* storage unavailable */ }
      today = previewFortune(previous)
      try {
        sessionStorage.setItem(PREVIEW_KEY, String(today.index))
      } catch { /* storage unavailable */ }
    } else {
      today = dailyFortune()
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

  useEffect(() => {
    const avatar = avatarRef.current
    if (!fortune || !avatar) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !avatar.animate) {
      setEntered(true)
      return
    }

    let animation: Animation | undefined
    const playEntrance = () => {
      if (animation) return
      const { width, left, top, height } = avatar.getBoundingClientRect()
      if (width === 0) {
        setEntered(true)
        return
      }
      // Measure the final slot so the same element can fly into place.
      const x = window.innerWidth / 2 - left - width / 2
      const y = window.innerHeight / 2 - top - height / 2
      const scale = Math.min(245, window.innerWidth * 0.65, window.innerHeight * 0.58) / width
      const centered = `translate(${x}px, ${y}px) scale(${scale})`
      animation = avatar.animate([
        { transform: centered, opacity: 0, offset: 0 },
        { transform: centered, opacity: 1, offset: 0.13 },
        { transform: centered, opacity: 1, offset: 0.68, easing: 'cubic-bezier(0.22, 0.8, 0.25, 1)' },
        { transform: 'none', opacity: 1, offset: 1 },
      ], { duration: 1300, fill: 'both' })
      animation.onfinish = () => setEntered(true)
    }

    const sheet = avatar.querySelector<HTMLImageElement>('.fortune-pose-b')
    const fallback = window.setTimeout(playEntrance, 600)
    if (sheet?.complete) playEntrance()
    else sheet?.addEventListener('load', playEntrance, { once: true })
    return () => {
      window.clearTimeout(fallback)
      sheet?.removeEventListener('load', playEntrance)
      animation?.cancel()
    }
  }, [fortune])

  if (!fortune) return null
  const character = characters[fortune.characterIndex]
  const poses = (motionIndex: number, layer: string, play: boolean) => (
    <div className={`fortune-character ${layer} ${spriteReady && play ? 'is-animated' : ''}`}
      data-motion={motions[motionIndex]} aria-hidden="true">
      <img className="fortune-sprite fortune-pose-a" src={character.sheet} width="704" height="352" alt=""
        style={{ left: `${motionIndex * -100}%` }} />
      <img className="fortune-sprite fortune-pose-b" src={character.sheet} width="704" height="352" alt=""
        style={{ left: `${motionIndex * -100}%` }} onLoad={layer === 'fortune-greeting' ? () => setSpriteReady(true) : undefined} />
    </div>
  )
  return (
    <AnalysisDialog title="오늘의 재물운" onClose={() => setFortune(null)}
      className={`fortune-dialog ${entered ? 'fortune-entered' : 'fortune-arriving'}`} closeText="×">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;600;700&display=swap" />
      <div className="fortune-card">
        <div className="fortune-meta">
          <span className="fortune-element" style={{ color: fortune.color }}>✦ {fortune.element}의 기운</span>
        </div>
        <div className="fortune-speaker">
          <div ref={avatarRef} className={`fortune-avatar ${spriteReady ? 'is-ready' : ''}`} role="img"
            aria-label={character.alt} data-motion-paused={motionPaused}>
            <img className="fortune-idle" src={character.image} width="144" height="144" alt="" />
            {poses(0, 'fortune-greeting', !entered)}
            {poses(fortune.motionIndex, 'fortune-reaction', entered)}
          </div>
          <div className="fortune-speech-intro">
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
        <div className="fortune-footer-actions">
          <button className="tb-btn fortune-motion-toggle" type="button" onClick={() => setMotionPaused((paused) => !paused)}
            aria-label={motionPaused ? '캐릭터 모션 재생' : '캐릭터 모션 일시정지'}>
            {motionPaused ? '▶' : 'Ⅱ'}
          </button>
          <button className="tb-btn on" type="button" onClick={() => setFortune(null)}>차트 보기</button>
        </div>
      </div>
    </AnalysisDialog>
  )
}
