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
      <g className="mascot-body" fill="#fffaf9" stroke="#503a3e" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
        <ellipse className="mascot-foot mascot-foot-back" cx="20" cy="38" rx="4.5" ry="3.3" />
        <ellipse className="mascot-foot mascot-foot-front" cx="35" cy="38" rx="4.5" ry="3.3" />
        <path d="M22 28c-4 1-7 5-5 8 2 3 15 4 21 1 4-2 3-7-1-10z" />
        <path d="M13 16c0-6 2-9 6-9 3 0 5 2 6 4 4-1 9-1 12 0 1-4 4-5 7-4 3 1 4 5 3 9 4 3 6 7 5 12-1 6-8 8-19 8-13 0-22-3-22-10 0-4 1-7 2-10z" />
        <path fill="#f6b8c7" stroke="none" d="M17 15c0-3 1-5 3-5 1 0 2 1 2 2zm23-3c1-2 3-3 4-2 1 1 1 3 0 5z" />
        <ellipse fill="#f6b8c7" stroke="none" cx="23" cy="27" rx="4" ry="2.6" />
        <ellipse fill="#f6b8c7" stroke="none" cx="46" cy="27" rx="4" ry="2.6" />
        <path fill="none" stroke="#ca7e98" strokeWidth=".9" d="m21 26-.5 1.5m3-1.5-.5 1.5m22-1.5-.5 1.5m3-1.5-.5 1.5" />
        <g className="mascot-open-eyes" fill="#503a3e" stroke="none">
          <ellipse cx="28" cy="22.4" rx="1.8" ry="2.4" /><ellipse cx="41" cy="22.4" rx="1.8" ry="2.4" />
          <path fill="white" d="M27.5 21h1v1h-1zm13 0h1v1h-1z" />
        </g>
        <path className="mascot-smiling-eyes" fill="none" d="M26 23q2-4 4 0m9 0q2-4 4 0" />
        <path fill="none" strokeWidth="1.3" d="M31 27q1.8 2 3.5 0 1.7 2 3.5 0" />
        <path className="mascot-paw" d="M38 34q4-1 5 1t-3 2" />
      </g>
    </svg>
  )
}
