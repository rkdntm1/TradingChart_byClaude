import type { IChartApi } from 'lightweight-charts'
import type { Interval } from './market/types'

export async function captureChart(chart: IChartApi, market: string, interval: Interval) {
  const image = chart.takeScreenshot(true, false)
  if (!image.width || !image.height) throw new Error('Empty chart')

  const element = chart.chartElement()
  const colors = getComputedStyle(element)
  const scale = image.width / (element.clientWidth || image.width)
  const heading = Math.round(34 * scale)
  const footer = Math.round(24 * scale)
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = heading + image.height + footer
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')

  context.fillStyle = colors.getPropertyValue('--panel').trim() || '#161a20'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, heading)
  context.textBaseline = 'middle'
  context.fillStyle = colors.getPropertyValue('--text').trim() || '#e6e8eb'
  context.font = `600 ${14 * scale}px ${colors.fontFamily || 'system-ui'}`
  context.fillText(`${market} · ${interval} · ChartView`, 10 * scale, heading / 2, canvas.width - 20 * scale)
  context.fillStyle = colors.getPropertyValue('--text-dim').trim() || '#8a8f98'
  context.font = `${11 * scale}px ${colors.fontFamily || 'system-ui'}`
  context.fillText('Charting by TradingView Lightweight Charts', 10 * scale,
    heading + image.height + footer / 2, canvas.width - 20 * scale)

  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Cannot encode PNG')), 'image/png')
  })
  const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-')
  return { png, filename: `ChartView-${market}-${interval}-${stamp}Z.png` }
}

export function downloadChart({ png, filename }: Awaited<ReturnType<typeof captureChart>>) {
  const url = URL.createObjectURL(png)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}
