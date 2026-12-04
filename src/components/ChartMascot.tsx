import { useEffect, useRef, type RefObject } from 'react'
import type { IChartApi, ISeriesApi, Logical } from 'lightweight-charts'
import type { Candle } from '../lib/market'

interface Props {
  chartRef: RefObject<IChartApi | null>
  seriesRef: RefObject<ISeriesApi<'Candlestick'> | null>
  candlesRef: RefObject<Candle[]>
}

export default function ChartMascot({ chartRef, seriesRef, candlesRef }: Props) {
  const spriteRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const sprite = spriteRef.current!
    const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let previous = 0
    let progress = 0
    let direction = 1

    function animate(now: number) {
      frame = requestAnimationFrame(animate)
      const elapsed = previous ? Math.min((now - previous) / 1000, 0.05) : 0
      previous = now
      const chart = chartRef.current
      const series = seriesRef.current
      const timeScale = chart?.timeScale()
      const last = candlesRef.current.length - 1
      const left = timeScale?.logicalToCoordinate(0 as Logical)
      const right = timeScale?.logicalToCoordinate(last as Logical)
      sprite.style.visibility = 'hidden'
      if (!chart || !timeScale || !series || last < 1 || left == null || right == null || right <= left) return

      const start = Math.max(30, left)
      const end = Math.min(timeScale.width() - 30, right)
      const distance = end - start
      if (distance < 24) return
      const x = start + (motionPreference.matches ? 0.5 : progress) * distance

      // Sample a few pixels apart so the character follows a smooth trail at dense zoom levels.
      const sampleWidth = Math.min(28, distance)
      const x1 = Math.max(start, Math.min(x - sampleWidth / 2, end - sampleWidth))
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
      const y1 = yAt((x1 - left) * barsPerPixel)
      const y2 = yAt((x1 + sampleWidth - left) * barsPerPixel)
      if (y1 == null || y2 == null) return

      const grade = (y2 - y1) / sampleWidth
      const downhill = grade * direction > 0.16
      const uphill = grade * direction < -0.16
      const height = chart.panes()[0]?.getHeight() ?? 0
      if (height < 96) return
      const y = yAt((x - left) * barsPerPixel)
      if (y == null || y < 0 || y >= height) return
      const angle = Math.max(-32, Math.min(32, Math.atan(grade) * 180 / Math.PI))
      const reduced = motionPreference.matches
      sprite.dataset.motion = reduced ? 'rest' : downhill ? 'slide' : uphill ? 'crawl' : 'walk'
      sprite.style.transform = `translate3d(${x - 27}px, ${y - 44}px, 0) rotate(${reduced ? 0 : angle}deg) scaleX(${reduced ? 1 : direction})`
      sprite.style.visibility = 'visible'

      if (!reduced) {
        const speed = downhill ? 85 : uphill ? 23 : 42
        progress = Math.max(0, Math.min(1, progress + direction * speed * elapsed / distance))
        if ((progress === 0 && direction < 0) || (progress === 1 && direction > 0)) direction *= -1
      }
    }

    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [chartRef, seriesRef, candlesRef])

  return (
    <svg ref={spriteRef} className="chart-mascot" width="54" height="46" viewBox="0 0 54 46" aria-hidden="true">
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
          <path fill="#9eddeb" strokeWidth=".65" d="M19 21.6q2.1.8 4 .1l-.6 1.8q-1.2.7-2-.5-.7.6-1.3.3zm13.7.1q2.1.7 4.1-.2l-.2 1.8q-.8.4-1.5-.3-.7 1.2-1.9.5z" />
          <path fill="#f5c8ce" strokeWidth="1.1" d="M25.3 24.6q.9-.1 1.3-1.2.7 1.5 1.5.5.6 1 1.8-.1l-.6 2.7.1 1.4-1.4-.3-1 .5-.3-1.5z" />
          <path fill="none" strokeWidth=".85" d="m6.8 15-1.2 2.2m3.4-1.7-1.1 2.1m41.4 10.9 1.2-2.1m.5 3.1 1.2-2.1" />
        </g>
        <path fill="none" strokeWidth="1.05" d="M15.1 32.6c7 4.5 16.5 5.5 22.2 4.9m-21.5-3.6c7 3.9 15.4 5 21.5 4.5" />
        <g className="mascot-pouch">
          <path fill="#edabc0" strokeWidth="1.2" d="M36.7 36.8c-.9-1.7-.1-2.8.9-2.7.7.1 1.1.5 1.7 1.1l2.2-.4c.4-1 .9-1.4 1.6-1.2 1 .2 1.4 1.3.9 2.3 2 2.5.3 5.2-3.1 5.5-3.6.4-5.6-1.1-4.2-4.6z" />
          <ellipse fill="#fff7f3" stroke="none" cx="40.8" cy="38.9" rx="1.5" ry="1" />
          <path fill="none" strokeWidth=".55" d="m40.1 38.9.7.3.8-.4" />
        </g>
      </g>
    </svg>
  )
}
