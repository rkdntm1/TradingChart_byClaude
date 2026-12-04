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
      const height = (chart.panes()[0]?.getHeight() ?? 0) - 6
      if (height < 96) return
      const y = Math.max(64, Math.min(height, y1 + (x - x1) * grade))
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
      <g className="mascot-body" fill="#fffdfb" stroke="#292227" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path className="mascot-foot mascot-foot-back" d="M19 36c-2.5 1.5-3 5-.6 6.4 2.2 1.3 5.4-.3 6.2-3.1" />
        <path className="mascot-foot mascot-foot-front" d="M31 38c.4 3.4 3.7 5.6 6 4 2-1.3 1.1-4.6-.7-6" />
        <path d="M20 31c-2.4 2-3 6-1 7.7 3.1 2.6 14.6 2.7 17.6-.3 1.6-1.7 1.1-5-1.5-7.4z" />
        <path d="M13 15c-2.6-3-.8-7.1 2.2-7.7 2.4-.5 4.1.8 5 2.5 4.6-1.8 11.8-1.8 16.3.1 1.4-2.2 3.2-3.2 5.4-2.5 2.9.9 4 4.3 2 7.4 3.1 3.2 5.5 7 4.6 11.5-1.3 6.2-8.4 9.6-19.8 9.6-11.2 0-19.4-3.4-20.2-10.4-.5-4.1 1.5-7.6 4.5-10.5z" />
        <path fill="none" strokeWidth="1.2" d="M15.1 11.7q.9-1.6 2.4-.7m22.4 0q1.4-.8 2.3.8" />
        <ellipse fill="#f5a7bb" stroke="none" cx="16.8" cy="27.7" rx="4.2" ry="2.9" />
        <ellipse fill="#f5a7bb" stroke="none" cx="41.6" cy="27.7" rx="4.2" ry="2.9" />
        <path fill="none" stroke="#a84968" strokeWidth=".85" d="m15.8 26.8-.6 1.5m3-1.5-.6 1.5m23-1.5-.6 1.5m3-1.5-.6 1.5" />
        <g className="mascot-open-eyes" stroke="none">
          <ellipse fill="#292227" cx="22.9" cy="22.2" rx="2.25" ry="2.95" />
          <ellipse fill="#292227" cx="34.9" cy="22.2" rx="2.25" ry="2.95" />
          <circle fill="white" cx="23.6" cy="21.2" r=".8" /><circle fill="white" cx="35.6" cy="21.2" r=".8" />
        </g>
        <path className="mascot-smiling-eyes" fill="none" d="M20.6 23.2q2.2-4.3 4.5 0m7.6 0q2.2-4.3 4.5 0" />
        <path className="mascot-mouth" fill="none" strokeWidth="1.25" d="M26.1 27q1.5 1.8 2.8-.1 1.3 1.9 2.8.1" />
        <path className="mascot-smile" fill="#f3a6b7" strokeWidth="1.1" d="M26.1 26.7q2.8 1 5.7 0c-.4 4.2-5.2 4.2-5.7 0z" />
        <path className="mascot-paw" d="M35.7 35.5c3.2-1.8 5.1-1.1 5.3.6.2 1.5-1.8 2.4-3.9 2.4" />
      </g>
    </svg>
  )
}
