import { memo, useEffect, useRef, type CSSProperties } from 'react'
import './snowfall.css'

export type SnowfallMode = 'screen' | 'chart' | 'off'

// Stable initial positions avoid restarting the motion on market updates.
function snowflakes() {
  let seed = 2325
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  return Array.from({ length: 44 }, (): CSSProperties => {
    const duration = 9 + random() * 13
    return {
      '--snow-left': `${1 + random() * 96}%`,
      '--snow-size': `${2.2 + random() * 3.8}px`,
      '--snow-duration': `${duration}s`,
      '--snow-delay': `${-random() * duration}s`,
      '--snow-drift': `${-24 + random() * 59}px`,
      '--snow-opacity': .62 + random() * .37,
      '--snow-still-top': `${6 + random() * 88}%`,
    } as CSSProperties
  })
}

const flakes = snowflakes()
const SNOW_SETTLE_DELAY = 1_000

export default memo(function Snowfall({ scope }: { scope: Exclude<SnowfallMode, 'off'> }) {
  const visibleFlakes = scope === 'screen' ? flakes : flakes.slice(0, 24)
  const bankRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bank = bankRef.current
    if (!bank) return
    let idleTimer: number
    const reset = () => {
      bank.removeAttribute('data-settling')
      window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => bank.setAttribute('data-settling', ''), SNOW_SETTLE_DELAY)
    }
    const onDrag = (event: PointerEvent) => {
      if (event.buttons) reset()
    }
    const onJump = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('.chart-latest')) reset()
    }
    reset()
    window.addEventListener('scroll', reset, { capture: true, passive: true })
    window.addEventListener('wheel', reset, { capture: true, passive: true })
    window.addEventListener('pointermove', onDrag, { capture: true, passive: true })
    window.addEventListener('click', onJump, true)
    window.addEventListener('resize', reset)
    return () => {
      window.clearTimeout(idleTimer)
      window.removeEventListener('scroll', reset, true)
      window.removeEventListener('wheel', reset, true)
      window.removeEventListener('pointermove', onDrag, true)
      window.removeEventListener('click', onJump, true)
      window.removeEventListener('resize', reset)
    }
  }, [scope])

  return <div className={`snowfall snowfall--${scope}`} aria-hidden="true">
    {visibleFlakes.map((style, index) => <span className="snowfall-flake" key={index} style={style} />)}
    {scope === 'screen' && <div className="snow-bank" ref={bankRef} />}
  </div>
})
