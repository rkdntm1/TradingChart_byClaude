import { memo, useEffect, useRef, type RefObject } from 'react'
import type { IChartApi, ISeriesApi, Logical } from 'lightweight-charts'
import type { Candle } from '../lib/market'

interface Props {
  chartRef: RefObject<IChartApi | null>
  seriesRef: RefObject<ISeriesApi<'Candlestick'> | null>
  candlesRef: RefObject<Candle[]>
  interactive: boolean
  christmas: boolean
}

interface Grab {
  pointerId: number
  startX: number
  startY: number
  anchorX: number
  anchorY: number
  x: number
  y: number
  moved: boolean
}

function renderedAnchor(sprite: HTMLButtonElement, fallback: { x: number; y: number }) {
  if (!sprite.hasAttribute('data-glide') || typeof DOMMatrixReadOnly === 'undefined') return fallback
  const transform = new DOMMatrixReadOnly(getComputedStyle(sprite).transform)
  return { x: transform.m41 + 27, y: transform.m42 + 44 }
}

function SantaHat({ offset }: { offset?: number }) {
  return <g transform={offset ? `translate(0 ${offset})` : undefined} stroke="#642921" strokeWidth="1.1">
    <path fill="#b4363c" d="M17 8.4c3.5-5.8 9.7-8.8 16.4-7.5 4.3.8 7.2 3.9 8.7 6.4l-3.8 1.4-4.5-3-1.1 3.6z" />
    <path fill="#fff7e8" d="M16.6 8c4.4.3 10 .3 15.8-.7 2.9-.5 3.4 3.7.8 4.3-5.7 1.2-12.4 1.3-17.1.6-2.3-.3-1.8-4.3.5-4.2z" />
    <circle fill="#fff7e8" cx="42" cy="7.4" r="2.6" />
  </g>
}

export default memo(function ChartMascot({ chartRef, seriesRef, candlesRef, interactive, christmas }: Props) {
  const spriteRef = useRef<HTMLButtonElement>(null)
  const pauseUntil = useRef(0)
  const pauseAt = useRef<{ x: number; y: number } | null>(null)
  const anchor = useRef({ x: 0, y: 0 })
  const grab = useRef<Grab | null>(null)
  const droppedAt = useRef<number | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    const sprite = spriteRef.current!
    const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
    const phone = matchMedia('(max-width: 900px)')
    let frame = 0
    let previous = 0
    let position: number | undefined
    let firstTime: number | undefined
    let direction = 1
    let speed = 0
    let slope = 0
    let drawY: number | undefined
    let tilt = 0
    let gait: 'walk' | 'slide' | 'crawl' = 'walk'
    let gaitChangedAt = -Infinity
    let frozenPrice: number | null = null
    const hide = () => {
      if (sprite.style.visibility !== 'hidden') sprite.style.visibility = 'hidden'
      drawY = undefined
    }
    const paint = (x: number, y: number, motion: string, angle = 0, facing = 1, glide = false) => {
      if (sprite.dataset.motion !== motion) sprite.dataset.motion = motion
      const face = facing < 0 ? 'left' : 'right'
      if (sprite.dataset.facing !== face) sprite.dataset.facing = face
      sprite.toggleAttribute('data-glide', glide && sprite.style.visibility === 'visible')
      sprite.style.transform = `translate3d(${x - 27}px, ${y - 44}px, 0) rotate(${angle}deg)`
      if (sprite.style.visibility !== 'visible') sprite.style.visibility = 'visible'
    }

    function animate(now: number) {
      frame = requestAnimationFrame(animate)
      const dragging = grab.current?.moved
      const reduced = motionPreference.matches
      const glide = phone.matches && !reduced
      // On phones the compositor interpolates between samples while the chart paints and processes live data.
      if (glide && !dragging && !pauseAt.current && droppedAt.current === null && previous && now - previous < 80) return
      const elapsed = previous ? Math.min((now - previous) / 1000, glide ? .20 : .05) : 0
      previous = now
      const chart = chartRef.current
      const series = seriesRef.current
      const timeScale = chart?.timeScale()
      const bars = candlesRef.current
      const last = bars.length - 1
      const left = timeScale?.logicalToCoordinate(0 as Logical)
      const right = timeScale?.logicalToCoordinate(last as Logical)
      if (!chart || !timeScale || !series || last < 1 || left == null || right == null || right <= left) return hide()

      const width = timeScale.width()
      const start = Math.max(30, left)
      const end = Math.min(width - 30, right)
      const distance = end - start
      if (distance < 0) return hide()
      const height = chart.panes()[0]?.getHeight() ?? 0
      if (height < 52) return hide()
      const floor = height - 6
      const ceiling = Math.min(52, floor)
      const fitY = (y: number) => Math.max(ceiling, Math.min(floor, y))
      const barsPerPixel = last / (right - left)
      const yAt = (index: number) => {
        const lower = Math.max(0, Math.min(last, Math.floor(index)))
        const higher = Math.min(last, lower + 1)
        const a = series.dataByIndex(lower)
        const b = series.dataByIndex(higher)
        if (!a || !b || !('close' in a) || !('close' in b)) return null
        const y1 = series.priceToCoordinate(a.close)
        const y2 = series.priceToCoordinate(b.close)
        if (y1 == null || y2 == null) return null
        return y1 + (y2 - y1) * Math.max(0, Math.min(1, index - lower))
      }

      if (grab.current?.moved) {
        const x = Math.max(27, Math.min(width - 27, grab.current.x))
        const y = fitY(grab.current.y)
        drawY = y
        paint(x, y, 'grab')
        return
      }

      // Keep the same candle when the canvas resizes or older candles are prepended.
      if (position !== undefined && firstTime !== bars[0].time) {
        const offset = bars.findIndex((bar) => bar.time === firstTime)
        position = offset < 0 ? undefined : position + offset
      }
      firstTime = bars[0].time
      if (position === undefined) {
        // Start away from the edges once a visible candle can fit the sprite.
        for (const fraction of [.5, .4, .6, .3, .7, .2, .8]) {
          const candidate = (start + distance * fraction - left) * barsPerPixel
          const y = yAt(candidate)
          if (y != null && y >= ceiling && y <= floor) {
            position = candidate
            break
          }
        }
        position ??= (start + distance / 2 - left) * barsPerPixel
      }
      if (droppedAt.current !== null) {
        position = (Math.max(start, Math.min(end, droppedAt.current)) - left) * barsPerPixel
        droppedAt.current = null
        pauseUntil.current = 0
        pauseAt.current = null
        frozenPrice = null
        speed = 0
        drawY = undefined
      }
      const paused = now < pauseUntil.current
      if (pauseAt.current) {
        if (paused) {
          position = (Math.max(start, Math.min(end, pauseAt.current.x)) - left) * barsPerPixel
          frozenPrice = series.coordinateToPrice(pauseAt.current.y)
        }
        pauseAt.current = null
      }
      const before = left + position / barsPerPixel
      const offscreen = before < start || before > end
      if (before <= start) direction = 1
      if (before >= end) direction = -1
      if (!paused || offscreen) {
        const next = Math.max(start, Math.min(end, before + (paused ? 0 : direction * speed * elapsed)))
        // Reverse at the clamped pixel edge before rounding through the candle index.
        if (next === start) direction = 1
        else if (next === end) direction = -1
        position = Math.max(0, Math.min(last, (next - left) * barsPerPixel))
      }
      const x = left + position / barsPerPixel

      // Sample a few pixels apart so the character follows a smooth trail at dense zoom levels.
      const sampleWidth = Math.min(28, distance)
      const x1 = Math.max(start, Math.min(x - sampleWidth / 2, end - sampleWidth))

      const y1 = yAt((x1 - left) * barsPerPixel)
      const y2 = yAt((x1 + sampleWidth - left) * barsPerPixel)
      if (y1 == null || y2 == null) return hide()

      const blend = offscreen || drawY === undefined ? 1 : 1 - Math.exp(-elapsed / .075)
      slope += ((sampleWidth ? (y2 - y1) / sampleWidth : 0) - slope) * blend
      const grade = slope * direction
      const nextGait = grade > (gait === 'slide' ? .08 : .16) ? 'slide'
        : grade < (gait === 'crawl' ? -.10 : -.20) ? 'crawl' : 'walk'
      if (nextGait !== gait && (!phone.matches || now - gaitChangedAt >= 280)) {
        gait = nextGait
        gaitChangedAt = now
      }
      if (paused && frozenPrice === null && drawY !== undefined) frozenPrice = series.coordinateToPrice(drawY)
      const priceY = paused && frozenPrice !== null ? series.priceToCoordinate(frozenPrice) : yAt(position)
      if (priceY == null) return hide()
      const y = fitY(priceY)
      drawY = fitY(paused ? y : (drawY ?? y) + (y - (drawY ?? y)) * blend)
      anchor.current = { x, y: drawY }
      frozenPrice = paused ? frozenPrice ?? series.coordinateToPrice(priceY) : null
      const angle = reduced || y !== priceY ? 0 : Math.max(-32, Math.min(32, Math.atan(slope) * 180 / Math.PI))
      tilt = angle === 0 ? 0 : tilt + (angle - tilt) * blend
      paint(x, drawY, paused ? 'cheer' : gait, tilt, reduced ? 1 : direction, glide && !paused && !offscreen)
      const targetSpeed = reduced ? 18 : gait === 'slide' ? 22 : gait === 'crawl' ? 19 : 42
      speed += (targetSpeed - speed) * (1 - Math.exp(-elapsed / .13))
    }

    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [chartRef, seriesRef, candlesRef])

  return (
    <button ref={spriteRef} className="chart-mascot" type="button" aria-label="치이카와 응원 보기"
      aria-description="드래그해서 다른 캔들로 이동" disabled={!interactive}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return
        const { x, y } = renderedAnchor(event.currentTarget, anchor.current)
        grab.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
          anchorX: x, anchorY: y, x, y, moved: false }
        suppressClick.current = false
        event.currentTarget.setPointerCapture(event.pointerId)
      }} onPointerMove={(event) => {
        const activeGrab = grab.current
        if (activeGrab?.pointerId !== event.pointerId) return
        const dx = event.clientX - activeGrab.startX
        const dy = event.clientY - activeGrab.startY
        if (!activeGrab.moved && Math.hypot(dx, dy) < 6) return
        activeGrab.moved = true
        activeGrab.x = activeGrab.anchorX + dx
        activeGrab.y = activeGrab.anchorY + dy
      }} onPointerUp={(event) => {
        const activeGrab = grab.current
        if (activeGrab?.pointerId !== event.pointerId) return
        if (activeGrab.moved) {
          droppedAt.current = activeGrab.anchorX + event.clientX - activeGrab.startX
          suppressClick.current = true
        }
        grab.current = null
      }} onLostPointerCapture={(event) => {
        if (grab.current?.pointerId === event.pointerId) grab.current = null
      }} onClick={(event) => {
        event.stopPropagation()
        if (event.detail > 0 && suppressClick.current) {
          suppressClick.current = false
          return
        }
        pauseAt.current = renderedAnchor(event.currentTarget, anchor.current)
        pauseUntil.current = performance.now() + 3000
      }}>
    <svg width="54" height="46" viewBox="0 0 54 46" aria-hidden="true">
      <g className="mascot-dust" fill="none" stroke="#e4a7ba" strokeWidth="1.8" strokeLinecap="round">
        <path d="M3 35h6M1 39h7M6 43h5" />
      </g>
      <g className="mascot-cheer-stars" strokeLinecap="round" strokeLinejoin="round">
        <path fill="#fff1a3" d="M2 10a4 4 0 1 1 8 0 4 4 0 0 1-8 0m19-5a4 4 0 1 1 8 0 4 4 0 0 1-8 0m22 5a4 4 0 1 1 8 0 4 4 0 0 1-8 0M1 29a3 3 0 1 1 6 0 3 3 0 0 1-6 0m46-1a3 3 0 1 1 6 0 3 3 0 0 1-6 0" />
        <path fill="#fffdf9" stroke="#9f7336" strokeWidth=".85" d="M6 7.6q.5 2 2.4 2.4Q6.5 10.5 6 12.4 5.5 10.5 3.6 10 5.5 9.6 6 7.6zm19-5q.5 2 2.4 2.4-1.9.5-2.4 2.4-.5-1.9-2.4-2.4 1.9-.4 2.4-2.4zm22 5q.5 2 2.4 2.4-1.9.5-2.4 2.4-.5-1.9-2.4-2.4 1.9-.4 2.4-2.4zM4 27.5v3M2.5 29h3m44.5-2.5v3M48.5 28h3" />
      </g>
      <g className="mascot-body" fill="#fffdf9" stroke="#171417" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.5 31.5c.8 4.5 4.2 8.8 8.8 9.8l1.4 1.9c.6.8 1.6.5 1.7-.6l.1-1c4.5.1 9.8-1.6 12.5-5.2l1.9-5z" />
        <path className="mascot-foot" d="M32.5 41.2c-2.9.5-3.3-1.1-1.4-2.7l1.3-.9q1.2.5 1.9 1.8" />
        <path d="M15.5 7.8c-2.2-1.7-1.5-5.2 1-5.6 1.7-.3 3 .9 3.5 2.8a24 24 0 0 1 14.3-.2c.5-2.2 2.1-3.3 3.7-2.8 2.5.6 2.9 3.7 1.2 5.3 6 3.6 9.1 9.2 9 15.4-.1 2.6-1 5.1-2.7 7.6l2.5 1.5q.8.6-.1 1.1c-6 2.9-17.8 5.7-29.6 1.3l-3.1-.8q-1.5.7-3.4.3c-1.3-.4-.7-1.3.1-2l1.2-1c-3.2-2.5-4.8-5.9-4.8-9.9 0-5.3 2.7-10.3 7.2-13z" />
        <path fill="none" strokeWidth="1.2" d="M12 33.1q1 .6 2.7-.1" />
        <ellipse fill="#efafbf" stroke="none" cx="17.1" cy="23.3" rx="3.6" ry="2.7" transform="rotate(-8 17.1 23.3)" />
        <ellipse fill="#efafbf" stroke="none" cx="39" cy="23.3" rx="3.6" ry="2.7" transform="rotate(8 39 23.3)" />
        <path fill="none" strokeWidth=".86" d="m15.2 22.5-.6 1.3m2.4-1.5-.7 1.7m2.3-1.4-.5 1.4m19-1.5-.5 1.3m2.3-1.4-.6 1.6m2.3-1.3-.5 1.3" />
        <path fill="none" strokeWidth="1.05" d="M19.5 14.8q1.2-.5 2.9-.4m9.5 0q1.6-.2 3 .4" />
        <g className="mascot-open-eyes" stroke="none">
          <ellipse fill="#171417" cx="21.5" cy="19.5" rx="2.55" ry="2.4" />
          <ellipse fill="#171417" cx="34" cy="19.5" rx="2.55" ry="2.4" />
          <path fill="#fff" d="M20.8 18.8c-.1-.6 1.4-1.1 1.6-.5.2.6-1.4 1.1-1.6.5zm12.5 0c-.1-.6 1.4-1.1 1.6-.5.2.6-1.4 1.1-1.6.5z" />
        </g>
        <path className="mascot-mouth" fill="none" strokeWidth="1.1" d="M25.3 24.2q1.4 1.6 2.3-.2l.2-.5.2.5q.8 1.9 2.4.2m-3.2 2.5h1.3" />
        <g className="mascot-cheer-face">
          <path fill="#171417" stroke="none" d="M18.4 19.6a3.1 3.25 0 1 1 6.2 0 3.1 3.25 0 0 1-6.2 0zm12.5 0a3.1 3.25 0 1 1 6.2 0 3.1 3.25 0 0 1-6.2 0z" />
          <path fill="white" stroke="none" d="M19.5 18.5c.2-1.2 2.9-1.7 3.3-.6.3.9-3.5 1.7-3.3.6zm12.5 0c.2-1.2 2.9-1.7 3.3-.6.3.9-3.5 1.7-3.3.6zm-12.1 2.9q1.1-1 2.9-.6-.6 1.3-2.9.6zm12.5 0q1.1-1 2.9-.6-.6 1.3-2.9.6z" />
          <path fill="none" strokeWidth="1.15" d="M24.9 24.5q1.7 1.6 2.9-.5 1.3 2.1 2.9.5m-3.7 2.3h1.6" />
        </g>
        <g className="mascot-falling-face">
          <path fill="none" strokeWidth=".95" d="m24 14.9.7 1.4.8-.4m5-.1.8.4.7-1.4" />
          <path fill="#171417" stroke="none" d="M18.8 20c.2-3.8 5.8-3.7 5.8-.3 0 2.8-5.9 3.2-5.8.3zm12.4-.2c0-3.4 5.7-3.4 5.9.2.1 2.9-5.9 2.7-5.9-.2z" />
          <path fill="white" stroke="none" d="M20 19.3q1.4-1.9 3.4-.5-1.2.8-3.4.5zm12.3-.5q2-1.4 3.6.5-2.5.4-3.6-.5z" />
          <path fill="#83d6f4" strokeWidth=".75" d="M18.6 21.2q2.3 1 4.8.2l-.5 2.1c-.3 1.5-1.4 1.9-2.2.4-.6 1-1.7.9-1.9-.3zm13.8.2q2.2.8 4.9-.3l-.3 2.1c-.2 1.5-1.2 1.6-1.9.7-.9 1.5-2.1 1-2.5-.6z" />
          <path fill="#c66475" strokeWidth="1.2" d="M24.7 24.7q1-.1 1.4-1.5 1 1.6 1.9.4.8 1.3 2.2 0l-.6 2.6.3 2.2-1.7-.3-1.7.6-.3-1.8z" />
          <path fill="none" strokeWidth=".85" d="m6.8 15-1.2 2.2m3.4-1.7-1.1 2.1m41.4 10.9 1.2-2.1m.5 3.1 1.2-2.1" />
        </g>
        <path fill="none" strokeWidth="1.05" d="M15.1 32.6c7 4.5 16.5 5.5 22.2 4.9m-21.5-3.6c7 3.9 15.4 5 21.5 4.5" />
        <g className="mascot-pouch">
          <path fill="#edabc0" strokeWidth="1.2" d="M36.7 36.8c-.9-1.7-.1-2.8.9-2.7.7.1 1.1.5 1.7 1.1l2.2-.4c.4-1 .9-1.4 1.6-1.2 1 .2 1.4 1.3.9 2.3 2 2.5.3 5.2-3.1 5.5-3.6.4-5.6-1.1-4.2-4.6z" />
          <ellipse fill="#fff7f3" stroke="none" cx="40.8" cy="38.9" rx="1.5" ry="1" />
          <path fill="none" strokeWidth=".55" d="m40.1 38.9.7.3.8-.4" />
        </g>
        {christmas && <SantaHat />}
      </g>
      <g className="mascot-climb" fill="#fffdf9" stroke="#171417" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
        <path fill="none" stroke="#e1ae3f" strokeWidth="1.1" d="m5 13 3-5m-4 1 5 3m39-4 3 5m-4-1 5-3M4 29l1 6m-3-4 5-1m43-1-1 6m-2-4 5 1" />
        <path d="M14 11.2c-2.7-2.8-1.1-5.8 1.3-5.9 1.4-.1 2.6.8 3.1 2.2a25 25 0 0 1 17.2-.3c.6-1.5 1.8-2.3 3.4-2 2.4.3 3.3 3.2 1.3 5.5 4.3 3.2 6.9 7.8 6.6 13-.2 3.1-1.2 5.8-3 8.1 2.1 1.5 1.1 3.4-1.2 3.5-.1 3.4-6.1 6.3-14.4 6.5l-1 1.1h-1.4l-1-1.1c-8.4-.3-14-3.2-14.3-6.4-2.2-.4-3.1-2.1-1-3.6a13 13 0 0 1-2.5-8.3c0-5 2.4-9.4 6.9-12.3z" />
        <path className="mascot-paw mascot-paw-back" d="M11.8 27.3c-1.5-1.6-3.9-1.2-3.9.3 0 .8.6 1.2 1.1 1.4-.9.9-.1 2.1 1.1 1.9-.3 1.2 1.3 1.7 2.3.6l.8-1.1" />
        <path className="mascot-paw" d="M42.2 27.3c1.5-1.6 3.9-1.2 3.9.3 0 .8-.6 1.2-1.1 1.4.9.9.1 2.1-1.1 1.9.3 1.2-1.3 1.7-2.3.6l-.8-1.1" />
        <ellipse fill="#efafbf" stroke="none" cx="16.5" cy="21.4" rx="4" ry="2.8" />
        <ellipse fill="#efafbf" stroke="none" cx="37.5" cy="21.4" rx="4" ry="2.8" />
        <path fill="none" strokeWidth=".9" d="m14.4 21.2-.6 1.6m2.6-1.7-.5 1.7m2.5-1.5-.5 1.5m17.8-1.5-.5 1.5m2.5-1.7-.5 1.7m2.4-1.6-.5 1.6M20.1 15.4q1-.7 2.4-.5m8.9 0q1.4-.2 2.4.5" />
        <path fill="none" strokeWidth="1.25" d="M18.6 19.4q2-2.1 4.2-1.2m8.4 0q2.3-.9 4.2 1.2m-9.7 6.2q1.2.7 2.6 0" />
        <path fill="#f6ccd2" strokeWidth="1.1" d="M23.9 20.9q1.7 1.9 3.2-.6 1.4 2.5 3.1.6l-1.5 1.3c-.2 2.4-1 3.3-1.6 3.3-1 0-1.7-1.3-1.6-3.2z" />
        {christmas && <SantaHat offset={2} />}
      </g>
    </svg>
    </button>
  )
})
