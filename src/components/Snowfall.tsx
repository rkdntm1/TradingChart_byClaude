import { memo, type CSSProperties } from 'react'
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

export default memo(function Snowfall({ scope }: { scope: Exclude<SnowfallMode, 'off'> }) {
  const visibleFlakes = scope === 'screen' ? flakes : flakes.slice(0, 24)
  return <div className={`snowfall snowfall--${scope}`} aria-hidden="true">
    {visibleFlakes.map((style, index) => <span className="snowfall-flake" key={index} style={style} />)}
  </div>
})
