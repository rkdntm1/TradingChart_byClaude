import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { dailyFortune, maskBirthName, personalFortune, previewFortune } from '../lib/dailyFortune'
import { isChristmasSeason } from '../lib/seasonal'
import type { BirthDetails } from '../lib/cloudPreferences'
import AnalysisDialog from './AnalysisDialog'
import FortuneCastPreview, { fortuneCast } from './FortuneCastPreview'
import fortuneTiger from '../assets/fortune-tiger.png'
import fortuneRabbit from '../assets/fortune-rabbit.png'
import fortuneMagpie from '../assets/fortune-magpie.png'
import tigerMotion from '../assets/fortune-tiger-motion.png'
import rabbitMotion from '../assets/fortune-rabbit-motion.png'
import magpieMotion from '../assets/fortune-magpie-motion.png'
import './fortuneDesign.css'

const KEY = 'chartview:daily-fortune-date'
const PREVIEW_KEY = 'chartview:fortune-preview-reading'
const DEPLOY_REVISION = import.meta.env.VITE_DEPLOY_REVISION ?? 'local'
const motions = ['wave', 'surprise', 'cry', 'laugh'] as const
const designs = [
  { id: 'chart', label: '차트 카드' },
  { id: 'paper', label: '달빛 한지' },
  { id: 'element', label: '오행 포인트' },
  { id: 'original', label: '기존 디자인' },
] as const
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

export default function DailyFortune({ birth, request, onPersonal }: {
  birth?: BirthDetails
  request: number
  onPersonal: () => void
}) {
  const params = new URLSearchParams(window.location.search)
  const mode = params.get('fortune')
  const designMode = mode === 'design'
  const castPreview = designMode && params.get('cast') === 'chiikawa'
  const hanbokCast = !designMode || castPreview
  const preview = mode === 'preview'
  const [card, setFortune] = useState<(ReturnType<typeof dailyFortune> & { characterIndex: number; motionIndex: number; birthLabel?: string; hourNote?: string }) | null>(null)
  const personalBirth = !designMode && !preview ? birth : undefined
  const fortune = card && personalBirth
    ? { ...card, ...personalFortune(personalBirth, Date.parse(card.date + 'T00:00:00+09:00')) }
    : card
  const [spriteReady, setSpriteReady] = useState(false)
  const [entered, setEntered] = useState(!hanbokCast)
  const [design, setDesign] = useState<(typeof designs)[number]['id']>(hanbokCast ? 'element' : 'chart')
  const [castIndex, setCastIndex] = useState(0)
  const [designOpen, setDesignOpen] = useState(true)
  const avatarRef = useRef<HTMLDivElement>(null)
  const previewOpened = useRef(false)
  const openedRequest = useRef(0)

  useEffect(() => {
    let today: ReturnType<typeof dailyFortune>
    if (request > openedRequest.current && !designMode && !preview) {
      openedRequest.current = request
      today = dailyFortune()
    } else if (designMode) {
      today = previewFortune(-1)
    } else if (preview) {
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
      const visit = `${today.date}:${DEPLOY_REVISION}`
      if (seenInPage === visit) return
      seenInPage = visit
      try {
        if (localStorage.getItem(KEY) === visit) return
        localStorage.setItem(KEY, visit)
      } catch {
        // The card can still be dismissed when storage is unavailable.
      }
    }
    setFortune({
      ...today,
      characterIndex: Math.floor(Math.random() * (hanbokCast ? fortuneCast.length : characters.length)),
      motionIndex: Math.floor(Math.random() * motions.length),
    })
  }, [designMode, hanbokCast, preview, request])

  useEffect(() => {
    const avatar = avatarRef.current
    if (!card || !avatar || entered || !designOpen) return

    let started = false
    let frame: number | undefined
    let safetyTimer: number | undefined
    const finishEntrance = (event: AnimationEvent) => {
      if (event.target === avatar) setEntered(true)
    }
    const playEntrance = () => {
      if (started) return
      started = true
      if (!hanbokCast && sheet?.naturalWidth) setSpriteReady(true)
      const { width, left, top, height } = avatar.getBoundingClientRect()
      if (width === 0) {
        setEntered(true)
        return
      }
      // Measure the final slot so the same element can fly into place.
      const x = window.innerWidth / 2 - left - width / 2
      const y = window.innerHeight / 2 - top - height / 2
      const scale = Math.min(245, window.innerWidth * 0.65, window.innerHeight * 0.58) / width
      avatar.style.setProperty('--fortune-intro-transform', `translate(${x}px, ${y}px) scale(${scale})`)
      avatar.dataset.introRunning = 'true'
      safetyTimer = window.setTimeout(() => setEntered(true), 1500)
    }

    const sheet = avatar.querySelector<HTMLImageElement>(hanbokCast ? '.fortune-cast-avatar' : '.fortune-pose-b')
    // A cached image can be ready before the parent dialog has opened and laid out its slots.
    const queueEntrance = () => { frame ??= window.requestAnimationFrame(playEntrance) }
    avatar.addEventListener('animationend', finishEntrance)
    const fallback = window.setTimeout(queueEntrance, 600)
    if (sheet?.complete) queueEntrance()
    else sheet?.addEventListener('load', queueEntrance, { once: true })
    return () => {
      window.clearTimeout(fallback)
      window.clearTimeout(safetyTimer)
      if (frame !== undefined) window.cancelAnimationFrame(frame)
      sheet?.removeEventListener('load', queueEntrance)
      avatar.removeEventListener('animationend', finishEntrance)
      delete avatar.dataset.introRunning
    }
  }, [hanbokCast, designOpen, entered, card])

  if (!fortune) return null
  if (designMode && !designOpen) {
    return <button type="button" className="tb-btn fortune-design-reopen" onClick={() => setDesignOpen(true)}>재물운 시안 다시 보기</button>
  }
  const close = () => {
    if (designMode) setDesignOpen(false)
    else setFortune(null)
  }
  const character = hanbokCast ? fortuneCast[designMode ? castIndex : fortune.characterIndex] : characters[fortune.characterIndex]
  const cast = 'title' in character ? character : undefined
  const christmas = isChristmasSeason(Date.parse(`${fortune.date}T00:00:00+09:00`))
  const name = cast?.title ?? character.name
  const poses = (sheet: string, motionIndex: number, layer: string, play: boolean) => (
    <div className={`fortune-character ${layer} ${spriteReady && play ? 'is-animated' : ''}`}
      data-motion={motions[motionIndex]} aria-hidden="true">
      <img className="fortune-sprite fortune-pose-a" src={sheet} width="704" height="352" alt=""
        style={{ left: `${motionIndex * -100}%` }} />
      <img className="fortune-sprite fortune-pose-b" src={sheet} width="704" height="352" alt=""
        style={{ left: `${motionIndex * -100}%` }} onLoad={layer === 'fortune-greeting' ? () => setSpriteReady(true) : undefined} />
    </div>
  )
  return (
    <AnalysisDialog title={personalBirth ? "나만의 재물운" : "오늘의 재물운"} onClose={close}
      className={`fortune-dialog ${entered ? 'fortune-entered' : 'fortune-arriving'} fortune-design fortune-design-${design}${personalBirth ? ' fortune-personal' : ''}`} closeText="×">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;600;700&display=swap" />
      {designMode && <div className="fortune-design-picker" role="group" aria-label="재물운 디자인 시안">
        {designs.map(({ id, label }) => (
          <button key={id} type="button" className="tb-btn" aria-pressed={design === id} onClick={() => setDesign(id)}>{label}</button>
        ))}
      </div>}
      {castPreview && <div className="fortune-design-picker fortune-cast-picker" role="group" aria-label="재물운 캐릭터">
        {fortuneCast.map(({ id, name }, index) => (
          <button key={id} type="button" className="tb-btn" aria-pressed={castIndex === index} onClick={() => setCastIndex(index)}>{name}</button>
        ))}
      </div>}
      {!designMode && !personalBirth && <button className="fortune-personal-action" type="button" onClick={() => {
        close()
        onPersonal()
      }}>
        <span aria-hidden="true">✦</span>
        <span>나만의 재물운 보기</span>
        <span aria-hidden="true">→</span>
      </button>}
      <div className="fortune-card" style={{ '--fortune-tone': fortune.color } as CSSProperties}>
        {personalBirth ? <dl className="fortune-birth-details" aria-label="사주 정보">
          <div><dt>이름</dt><dd>{maskBirthName(personalBirth.birth_name)}</dd></div>
          <div><dt>성별</dt><dd>{personalBirth.gender === 'female' ? '여성' : '남성'}</dd></div>
          <div><dt>태어난 일시</dt><dd>{personalBirth.birth_date} {personalBirth.birth_time?.slice(0, 5) ?? '시간 미상'} <small>(한국 시간)</small></dd></div>
          {fortune.birthLabel && <div><dt>내 사주</dt><dd>{fortune.birthLabel}</dd></div>}
        </dl> : <div className="fortune-meta">
          <span className="fortune-element" style={design === 'original' ? { color: fortune.color } : undefined}>✦ {fortune.element}의 기운</span>
        </div>}
        <div className="fortune-speaker">
          <div ref={avatarRef} className={`fortune-avatar ${spriteReady ? 'is-ready' : ''}`} role="img"
            aria-label={'alt' in character ? character.alt : `${character.name} · ${character.title}${christmas ? ' · 크리스마스 복장' : ''}`}>
            {'sheet' in character ? <>
              <img className="fortune-idle" src={character.image} width="144" height="144" alt="" />
              {poses(character.sheet, 0, 'fortune-greeting', !entered)}
              {poses(character.sheet, fortune.motionIndex, 'fortune-reaction', entered)}
            </> : <FortuneCastPreview key={character.id} character={character} christmas={christmas} />}
          </div>
          <div className="fortune-speech-intro">
            <span className="fortune-name">{name}</span>
            <p>{'greeting' in character ? character.greeting : character.greetings[fortune.motionIndex]}</p>
          </div>
        </div>
        <blockquote className="fortune-dialogue" aria-label={`${name}의 운세`} aria-live="polite">
          {personalBirth && <span className="fortune-element">✦ {fortune.element}의 기운</span>}
          <h3>{fortune.line}</h3>
          <p>{fortune.note}</p>
          {fortune.hourNote && <p>{fortune.hourNote}</p>}
          {cast?.advice[fortune.element] && <p className="fortune-cast-advice">{cast.advice[fortune.element]}</p>}
          <p className="fortune-charm">{character.charm} · <b>{fortune.charm}</b></p>
        </blockquote>
        <p className="fortune-market-note"><strong>투자 관점</strong> {fortune.marketNote}</p>
      </div>
      <div className="fortune-footer">
        <button className="tb-btn on" type="button" onClick={close}>차트 보기</button>
      </div>
    </AnalysisDialog>
  )
}
