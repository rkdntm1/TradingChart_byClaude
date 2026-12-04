import { useEffect, useRef, type RefObject } from 'react'
import type { IChartApi, ISeriesApi, Logical } from 'lightweight-charts'
import type { Candle } from '../lib/market'

interface Props {
  chartRef: RefObject<IChartApi | null>
  seriesRef: RefObject<ISeriesApi<'Candlestick'> | null>
  candlesRef: RefObject<Candle[]>
  interactive: boolean
}

export default function ChartMascot({ chartRef, seriesRef, candlesRef, interactive }: Props) {
  const spriteRef = useRef<HTMLButtonElement>(null)
  const pauseUntil = useRef(0)

  useEffect(() => {
    const sprite = spriteRef.current!
    const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let previous = 0
    let position: number | undefined
    let firstTime: number | undefined
    let direction = 1
    let speed = 0
    let frozenPrice: number | null = null

    function animate(now: number) {
      frame = requestAnimationFrame(animate)
      const elapsed = previous ? Math.min((now - previous) / 1000, 0.05) : 0
      previous = now
      const chart = chartRef.current
      const series = seriesRef.current
      const timeScale = chart?.timeScale()
      const bars = candlesRef.current
      const last = bars.length - 1
      const left = timeScale?.logicalToCoordinate(0 as Logical)
      const right = timeScale?.logicalToCoordinate(last as Logical)
      sprite.style.visibility = 'hidden'
      if (!chart || !timeScale || !series || last < 1 || left == null || right == null || right <= left) return

      const width = timeScale.width()
      const start = Math.max(30, left)
      const end = Math.min(width - 30, right)
      const distance = end - start
      if (distance < 24) return
      const barsPerPixel = last / (right - left)
      const paused = now < pauseUntil.current
      const reduced = motionPreference.matches

      // Keep the same candle when the canvas resizes or older candles are prepended.
      if (position !== undefined && firstTime !== bars[0].time) {
        const offset = bars.findIndex((bar) => bar.time === firstTime)
        position = offset < 0 ? undefined : position + offset
      }
      firstTime = bars[0].time
      position ??= ((reduced ? (start + end) / 2 : start) - left) * barsPerPixel
      if (!paused && !reduced) {
        const before = left + position / barsPerPixel
        if (before <= start) direction = 1
        if (before >= end) direction = -1
        // Reenter at the edge after the user pans far enough to leave the mascot offscreen.
        const next = before < -width ? start : before > 2 * width ? end : before + direction * speed * elapsed
        position = Math.max(0, Math.min(last, (next - left) * barsPerPixel))
      }
      const x = left + position / barsPerPixel
      if (x < 0 || x > width) return

      // Sample a few pixels apart so the character follows a smooth trail at dense zoom levels.
      const sampleWidth = Math.min(28, distance)
      const x1 = Math.max(start, Math.min(x - sampleWidth / 2, end - sampleWidth))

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
      const y1 = yAt((x1 - left) * barsPerPixel)
      const y2 = yAt((x1 + sampleWidth - left) * barsPerPixel)
      if (y1 == null || y2 == null) return

      const grade = (y2 - y1) / sampleWidth
      const downhill = grade * direction > 0.12
      const uphill = grade * direction < -0.16
      const height = chart.panes()[0]?.getHeight() ?? 0
      if (height < 96) return
      const y = paused && frozenPrice !== null ? series.priceToCoordinate(frozenPrice) : yAt(position)
      if (y == null || y < 0 || y >= height) return
      frozenPrice = paused ? frozenPrice ?? series.coordinateToPrice(y) : null
      const frontal = paused || reduced
      const angle = frontal ? 0 : Math.max(-32, Math.min(32, Math.atan(grade) * 180 / Math.PI))
      sprite.dataset.motion = paused ? 'cheer' : reduced ? 'rest' : downhill ? 'slide' : uphill ? 'crawl' : 'walk'
      sprite.style.transform = `translate3d(${x - 27}px, ${y - 44}px, 0) rotate(${angle}deg) scaleX(${frontal ? 1 : direction})`
      sprite.style.visibility = 'visible'
      speed = downhill ? 22 : uphill ? 23 : 42
    }

    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [chartRef, seriesRef, candlesRef])

  return (
    <button ref={spriteRef} className="chart-mascot" type="button" aria-label="치이카와 응원 보기" disabled={!interactive}
      onPointerDown={(event) => {
        if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId)
      }} onClick={(event) => {
        event.stopPropagation()
        pauseUntil.current = performance.now() + 3000
      }}>
    <svg width="54" height="46" viewBox="0 0 54 46" aria-hidden="true">
      <g className="mascot-dust" fill="none" stroke="#e4a7ba" strokeWidth="1.8" strokeLinecap="round">
        <path d="M3 35h6M1 39h7M6 43h5" />
      </g>
      <g className="mascot-body" fill="#fffdf9" stroke="#171417" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.5 31.5c.8 4.5 4.2 8.8 8.8 9.8l1.4 1.9c.6.8 1.6.5 1.7-.6l.1-1c4.5.1 9.8-1.6 12.5-5.2l1.9-5z" />
        <path className="mascot-foot" d="M32.5 41.2c-2.9.5-3.3-1.1-1.4-2.7l1.3-.9q1.2.5 1.9 1.8" />
        <path d="M15.5 7.8c-2.2-1.7-1.5-5.2 1-5.6 1.7-.3 3 .9 3.5 2.8a24 24 0 0 1 14.3-.2c.5-2.2 2.1-3.3 3.7-2.8 2.5.6 2.9 3.7 1.2 5.3 6 3.6 9.1 9.2 9 15.4-.1 2.6-1 5.1-2.7 7.6l2.5 1.5q.8.6-.1 1.1c-6 2.9-17.8 5.7-29.6 1.3l-3.1-.8q-1.5.7-3.4.3c-1.3-.4-.7-1.3.1-2l1.2-1c-3.2-2.5-4.8-5.9-4.8-9.9 0-5.3 2.7-10.3 7.2-13z" />
        <path className="mascot-paw" fill="none" strokeWidth="1.2" d="M12 33.1q1 .6 2.7-.1" />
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
      </g>
      <g className="mascot-cheer" fill="#fffdf9" stroke="#56302b" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15.4 8c-2.4-1.4-2.5-4.1-.5-4.9 1.7-.7 3.3.3 4 2 4-1.7 10.6-1.8 15-.1.6-2 2-3 3.7-2.5 2.3.7 2.4 3.4.6 4.9 5.5 3.7 8.7 9.1 8.7 15.4 0 6.1-2.1 11.5-6.1 14.7-3.5 2.8-8 4.3-13.1 4.1l-.7 1.7q-.8 1.1-1.5-.1l-.7-1.7a18 18 0 0 1-13.3-8.7C7.4 25.8 7.5 14.7 15.4 8z" />
        <path fill="none" d="M19.2 15.5q1-.5 2.3-.3m9.9 0q1.3-.2 2.5.3m-15 3.6q1.3-1 2.7-.2m9.8.1q1.4-.8 2.7.1m-9.8 3.9q1.2 1.5 2.4 0 1.3 1.5 2.7 0m-3.5 2.4q1 .5 2.2-.1" />
        <path fill="#efb6c3" stroke="none" d="M13.4 22.8c0-2 6.4-2.5 6.6 0 .3 2.6-6.9 2.9-6.6 0zm20.7 0c0-2.5 6.7-2.4 6.6 0 .1 2.8-6.7 2.8-6.6 0z" />
        <path strokeWidth=".8" d="m15.3 22.3-.5 1.1m2.2-1.3-.6 1.4m2.1-1.4-.5 1.3m18.4-1.2-.5 1.2m2.1-1.3-.6 1.4m2.1-1.3-.5 1.2" />
        <path d="M9.7 27.6c-1-1.3-1.9-5 .2-5.6 2-.7 2.6 1.1 2.9 3.8 2.1-.2 3.2 1 2.4 2 .9.5 1 1.5.3 2.2.4 1.4-1 2.6-2.5 2.8-3.4.5-6.4-1.6-5.7-3.4.4-1 1.1-1.7 2.4-1.8z" />
        <path fill="none" strokeWidth=".85" d="m12.9 27.9 2.2-.1m-2 2.3 2.2-.2" />
        <path fill="#c98762" strokeWidth="1.25" d="M34.4 26.5c-2-1.9-.1-3.9 1.6-2.6l.8 1c1.3-.5 3-.5 4.4.1 1.2-1.7 3.7-.5 2.2 1.7 2.3 2.5 2.2 5.2.1 6.8l.9 2.8c.4 1.6-1 2.1-2.4 1.2-1.1 1-4 1-5.4-.1-1.6 1-3.1.3-2.5-1.4l.8-2.5c-2.8-1.1-2.7-5-.5-7z" />
        <circle fill="#fff5ec" strokeWidth=".75" cx="39.3" cy="31.3" r="1.8" />
        <path d="M37.3 29h.2m3.4 0h.2m-2 1.9h.4" strokeWidth=".85" />
        <path d="M46.6 32.5c1.3 1.2-.8 3-2.6 2.9-1.5-.1-2.7-1.1-2-2.1.5-.8 1.2-.7 2.1-.4.9-1 1.8-1.1 2.5-.4z" />
        <text x="46" y="13" fill="#56302b" stroke="none" fontSize="7.5" fontWeight="800">굿</text>
      </g>
    </svg>
    </button>
  )
}
