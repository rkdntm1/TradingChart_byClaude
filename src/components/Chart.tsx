import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  createChart,
  createSeriesMarkers,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type IPanePrimitive,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type ISeriesPrimitive,
  type Logical,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import {
  baseOf,
  bucketStart,
  formatPrice,
  KST_OFFSET,
  priceDecimals,
  shiftBucket,
  sourceOf,
  type Candle,
  type Interval,
} from '../lib/market'
import { buildIndicator, DEFAULT_PARAMS, INDICATORS, type IndicatorGroup, type IndicatorId, type IndicatorParams } from '../lib/chartIndicators'
import { swingPivots } from '../lib/indicators'
import { priceZones, priceZoneOverlay, type Zone } from '../lib/priceZones'
import { captureChart, downloadChart } from '../lib/chartCapture'
import { drawChartBackdrop } from '../lib/chartBackdrop'
import { isChristmasSeason } from '../lib/seasonal'
import christmasBackdrop from '../assets/chart-christmas-background.jpg'
import SwingValidation from './SwingValidation'
import AnalysisDialog from './AnalysisDialog'
import {
  colorOf,
  DRAW_COLORS,
  DRAW_WIDTHS,
  defaultDrawingWidth,
  DrawingsPrimitive,
  loadDrawings,
  POINTS_NEEDED,
  saveDrawings,
  TEXT_PLACEHOLDER,
  TEXT_SIZES,
  DEFAULT_TEXT_SIZE,
  type Drawing,
  type Point,
  type ToolId,
} from '../lib/drawings'
import DrawingToolbar from './DrawingToolbar'
import ChartMascot from './ChartMascot'
import Snowfall, { type SnowfallMode } from './Snowfall'
import PriceZoneDetails from './PriceZoneDetails'
import { GUEST_DRAWING_LIMIT, type Preferences } from '../lib/accountPreferences'

/** Fired after a chart saves drawings, so other charts showing the same market can reload. */
const DRAWINGS_EVENT = 'chartview:drawings'
const drawingClipboard = new WeakMap<Preferences, { market: string; drawing: Drawing }>()
const SNOWFALL_OPTIONS: ReadonlyArray<{ id: SnowfallMode; label: string }> = [
  { id: 'screen', label: '화면 전체' },
  { id: 'chart', label: '차트 안' },
  { id: 'off', label: '끄기' },
]

function saveAndNotify(preferences: Preferences, market: string, drawings: Drawing[], source: string) {
  saveDrawings(preferences, market, drawings)
  window.dispatchEvent(new CustomEvent(DRAWINGS_EVENT, { detail: { preferences, market, source } }))
}

export const UP = '#e8473f'
export const DOWN = '#3b74f0'

const toTime = (utcSec: number) => (utcSec + KST_OFFSET) as UTCTimestamp
const BTC_HALVINGS_MS = [
  '2012-11-28T15:24:38Z', '2016-07-09T16:46:13Z', '2020-05-11T19:23:43Z', '2024-04-20T00:09:27Z',
].map(value => Date.parse(value))
const NEXT_HALVING_WINDOW = [
  Date.parse('2028-03-01T00:00:00+09:00') / 1000,
  Date.parse('2028-05-01T00:00:00+09:00') / 1000,
]
const NEXT_HALVING_LABEL = '2028년 3~4월 예상'
export type ChartKind = 'candles' | 'line' | 'heikin'

function readChartAppearance(element: HTMLElement) {
  const css = getComputedStyle(element)
  const colors = { up: css.getPropertyValue('--up').trim() || UP, down: css.getPropertyValue('--down').trim() || DOWN }
  return {
    colors,
    candleFill: {
      up: css.getPropertyValue('--chart-candle-up').trim() || colors.up,
      down: css.getPropertyValue('--chart-candle-down').trim() || colors.down,
    },
    layout: {
      textColor: css.getPropertyValue('--text-dim').trim() || '#8a8f98',
      fontFamily: css.getPropertyValue('--chart-axis-font').trim() || 'inherit',
    },
    grid: {
      vertLines: { color: css.getPropertyValue('--chart-grid-vertical').trim() || 'rgba(128,128,128,0.08)' },
      horzLines: { color: css.getPropertyValue('--chart-grid-horizontal').trim() || 'rgba(128,128,128,0.08)' },
    },
  }
}

const candlePaletteOptions = ({ colors, candleFill }: ReturnType<typeof readChartAppearance>, lineMode: boolean) => ({
  upColor: lineMode ? 'transparent' : candleFill.up,
  downColor: lineMode ? 'transparent' : candleFill.down,
  borderUpColor: colors.up,
  borderDownColor: colors.down,
  wickUpColor: colors.up,
  wickDownColor: colors.down,
})

const volumeBar = (bar: Candle, { up, down }: { up: string; down: string }) => ({
  time: toTime(bar.time), value: bar.volume, color: `${bar.close >= bar.open ? up : down}66`,
})

function heikinAshi(bar: Candle, previous?: Candle): Candle {
  const close = (bar.open + bar.high + bar.low + bar.close) / 4
  const open = previous ? (previous.open + previous.close) / 2 : (bar.open + bar.close) / 2
  return { ...bar, open, close, high: Math.max(bar.high, open, close), low: Math.min(bar.low, open, close) }
}

interface Props {
  preferences: Preferences
  signedIn: boolean
  onDrawingLimit: () => void
  rsiShading: boolean
  rsiDivergence: boolean
  onToggleRsiDivergence: () => void
  onToggleRsiShading: () => void
  market: string
  interval: Interval
  indicators: IndicatorId[]
  showSwings: boolean
  showVolumeSpikes: boolean
  christmasBackground: 'auto' | 'on' | 'off'
  onChristmasBackgroundChange: (enabled: boolean) => void
  snowfall: SnowfallMode
  onSnowfallChange: (mode: SnowfallMode) => void
  showHalvings: boolean
  onToggleHalvings: () => void
  onToggleVolumeSpikes: () => void
  showDrawings: boolean
  onShowDrawings: (visible: boolean) => void
  showBuyZones: boolean
  showSellZones: boolean
  onToggleZones: (side: Zone['side']) => void
  showMascot: boolean
  onToggleMascot: () => void
  /** Active alert prices for this market, drawn as dashed lines. */
  alertPrices: { id: string; price: number }[]
  onRemoveAlert: (id: string) => void
  /** False while the market is closed (US stocks off-hours or on a holiday): hides the bar countdown. */
  marketOpen?: boolean
  /** Periods / multipliers for the indicators (from the settings panel). */
  indicatorParams?: IndicatorParams
  /** In a multi-chart layout, show actions for the active chart. */
  active?: boolean
  sync?: EventTarget
  kind: ChartKind
  newspaper: boolean
  mobileOptions?: React.ReactNode
  /** Called when the user places an alert with the chart's alert tool. */
  onAlertAt: (price: number) => void
  canAlertAt: boolean
  fullscreen?: boolean
  onToggleFullscreen?: () => void
}

interface Legend {
  bar: Candle
  /** Index into the loaded bars (for indicator values). */
  index: number
  prevClose?: number
}

type ScaleMode = 'normal' | 'log' | 'percent'

const SCALE_MODE: Record<ScaleMode, PriceScaleMode> = {
  normal: PriceScaleMode.Normal,
  log: PriceScaleMode.Logarithmic,
  percent: PriceScaleMode.Percentage,
}

function readPref<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback
  } catch {
    return fallback
  }
}

function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

const legendAt = (bars: Candle[], i: number): Legend => ({ bar: { ...bars[i] }, index: i, prevClose: bars[i - 1]?.close })

/** "12:34" / "1:02:03" / "2일 03:04:05" until the current bar closes. */
function fmtCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  const clock = h || d ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
  return d ? `${d}일 ${clock}` : clock
}

export default function Chart({ market, interval, indicators, preferences, signedIn, onDrawingLimit, rsiShading, onToggleRsiShading, rsiDivergence, onToggleRsiDivergence, showSwings, showVolumeSpikes, christmasBackground, onChristmasBackgroundChange, snowfall, onSnowfallChange, onToggleVolumeSpikes, showHalvings, onToggleHalvings, showDrawings, onShowDrawings, showBuyZones, showSellZones, onToggleZones, showMascot, onToggleMascot, alertPrices, onRemoveAlert, onAlertAt, canAlertAt, fullscreen, onToggleFullscreen, marketOpen = true, indicatorParams = DEFAULT_PARAMS, active = true, sync, kind, newspaper, mobileOptions }: Props) {
  /** Identifies this chart in drawing-change events, so it ignores its own. */
  const instanceId = useRef(Math.random().toString(36).slice(2)).current
  const alertsRef = useRef(alertPrices)
  alertsRef.current = alertPrices
  const [selectedAlert, setSelectedAlert] = useState<{ id: string; market: string; interval: Interval; x: number } | null>(null)
  const alertSelection = selectedAlert?.market === market && selectedAlert.interval === interval
    ? alertPrices.find(alert => alert.id === selectedAlert.id) : undefined
  const highlightedAlert = alertSelection?.id
  const alertActionsRef = useRef<HTMLDivElement>(null)
  const onAlertAtRef = useRef(onAlertAt)
  onAlertAtRef.current = onAlertAt
  const containerRef = useRef<HTMLDivElement>(null)
  const [validation, setValidation] = useState<Candle[] | null>(null)
  const priceMenuRef = useRef<HTMLDivElement>(null)
  const lastChartTouch = useRef(-Infinity)
  const [priceMenu, setPriceMenu] = useState<{ x: number; y: number; point: Point; market: string; interval: Interval } | null>(null)
  const legendId = useId()
  const [legendExpanded, setLegendExpanded] = useState<boolean>()
  const optionsId = useId()
  const chartControlsRef = useRef<HTMLDivElement>(null)
  const optionsButtonRef = useRef<HTMLButtonElement>(null)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const menuOpen = priceMenu?.market === market && priceMenu.interval === interval

  useEffect(() => {
    if (!optionsOpen) return
    const closeOutside = (event: PointerEvent) => {
      if (!chartControlsRef.current?.contains(event.target as Node)) setOptionsOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [optionsOpen])

  useEffect(() => {
    if (!menuOpen) return
    const close = () => setPriceMenu(null)
    const outside = (event: PointerEvent) => {
      if (!priceMenuRef.current?.contains(event.target as Node)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('keydown', escape, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('resize', close)
    }
  }, [menuOpen])
  const chartRef = useRef<IChartApi | null>(null)
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const candleColors = useRef({ up: UP, down: DOWN })
  const swingMarkersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const zoneOverlayRef = useRef<ReturnType<typeof priceZoneOverlay> | null>(null)
  const [zoneData, setZoneData] = useState<{ all: Zone[]; visible: Zone[]; higher: Zone[] }>()
  const [zoneSelection, setZoneSelection] = useState<{ key: string; price: number; side: Zone['side'] }>()
  const higherInterval = interval === '4h' ? '1D' : interval === '1D' ? '1W' : undefined
  const higherLabel = higherInterval === '1W' ? '주봉' : higherInterval ? '일봉' : ''
  const lineRef = useRef<ISeriesApi<'Line'> | null>(null)
  const swingsEnabled = useRef(showSwings)
  function renderSwings() {
    const bars = candlesRef.current
    swingMarkersRef.current?.setMarkers(swingsEnabled.current ? swingPivots(bars).map(({ index, side }) => {
      const bar = bars[index]
      const high = side === 'high'
      return {
        time: toTime(bar.time),
        position: high ? 'atPriceTop' : 'atPriceBottom',
        price: high ? bar.high : bar.low,
        shape: high ? 'arrowDown' : 'arrowUp',
        color: high ? '#e8473f' : '#2877e6',
      }
    }) : [])
  }
  const volumeMarkersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const volumeSpikes = useRef<SeriesMarker<Time>[]>([])
  const volumeSpikesEnabled = useRef(showVolumeSpikes)
  const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const candlesRef = useRef<Candle[]>([])
  const groupsRef = useRef<IndicatorGroup[]>([])
  const hoveringRef = useRef(false)
  const [scaleMode, setScaleMode] = useState<ScaleMode>(() => readPref<ScaleMode>('chartview:scale', 'normal'))
  const [magnet, setMagnet] = useState(() => readPref<string>('chartview:magnet', 'off') === 'on')
  const magnetRef = useRef(magnet)
  magnetRef.current = magnet
  const [awayFromLatest, setAwayFromLatest] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const christmas = isChristmasSeason(now)
  const showChristmasBackground = newspaper && (christmasBackground === 'auto' ? christmas : christmasBackground === 'on')
  const [groups, setGroups] = useState<IndicatorGroup[]>([])
  const [precision, setPrecision] = useState(0)
  const [legend, setLegend] = useState<Legend | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [capturing, setCapturing] = useState(false)
  const [captureFailed, setCaptureFailed] = useState(false)
  const [capturePreview, setCapturePreview] = useState<{ url: string; filename: string } | null>(null)
  useEffect(() => {
    if (capturePreview) return () => URL.revokeObjectURL(capturePreview.url)
  }, [capturePreview])

  // Drawing tools
  const primRef = useRef<DrawingsPrimitive | null>(null)
  const intervalRef = useRef(interval)
  intervalRef.current = interval
  const marketRef = useRef(market)
  marketRef.current = market
  const [tool, setTool] = useState<ToolId>('cursor')
  const toolRef = useRef(tool)
  toolRef.current = tool
  const [draftStage, setDraftStage] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawCount, setDrawCount] = useState(0)
  const drawingLimit = signedIn ? Infinity : GUEST_DRAWING_LIMIT
  const onDrawingLimitRef = useRef(onDrawingLimit)
  onDrawingLimitRef.current = onDrawingLimit
  const canAddDrawing = () => {
    if ((primRef.current?.drawings.length ?? 0) < drawingLimit && preferences.canGrowDrawings?.(1) !== false) return true
    onDrawingLimitRef.current()
    return false
  }

  const canAddDrawingRef = useRef(canAddDrawing)
  canAddDrawingRef.current = canAddDrawing

  const persist = () => {
    const prim = primRef.current!
    saveAndNotify(preferences, marketRef.current, prim.drawings, instanceId)
    setDrawCount(prim.drawings.length)
  }

  // Undo / redo: snapshots of the drawing list, per market (cleared on market change).
  const undoRef = useRef<Drawing[][]>([])
  const redoRef = useRef<Drawing[][]>([])
  const [, setHistoryVersion] = useState(0)
  const HISTORY_LIMIT = 50
  const snapshot = (): Drawing[] => JSON.parse(JSON.stringify(primRef.current?.drawings ?? []))
  /** Record the current drawings before a change, so it can be undone. */
  const pushHistory = (before: Drawing[] = snapshot()) => {
    undoRef.current.push(before)
    if (undoRef.current.length > HISTORY_LIMIT) undoRef.current.shift()
    redoRef.current = []
    setHistoryVersion((v) => v + 1)
  }
  const restore = (from: React.MutableRefObject<Drawing[][]>, to: React.MutableRefObject<Drawing[][]>) => {
    const prim = primRef.current!
    const prev = from.current.at(-1)
    if (!prev) return
    if (prev.length > drawingLimit || preferences.canGrowDrawings?.(prev.length - prim.drawings.length) === false) {
      onDrawingLimitRef.current()
      return
    }
    from.current.pop()
    to.current.push(snapshot())
    prim.drawings = prev
    textRecordedRef.current = null // next memo edit starts a new undo step
    prim.draft = null
    setDraftStage(0)
    if (!prev.some((d) => d.id === prim.selectedId)) {
      prim.selectedId = null
      setSelectedId(null)
    }
    persist()
    setHistoryVersion((v) => v + 1)
    prim.update()
  }
  const pushHistoryRef = useRef(pushHistory)
  pushHistoryRef.current = pushHistory
  /** Memo that was just placed, so its text box gets focus. */
  const [editingTextId, setEditingTextId] = useState<string | null>(null)
  /** Id of the memo whose current editing session is already in the undo history. */
  const textRecordedRef = useRef<string | null>(null)
  const undo = () => restore(undoRef, redoRef)
  const undoDrawing = useRef(undo)
  undoDrawing.current = undo
  const redo = () => restore(redoRef, undoRef)

  const select = (id: string | null) => {
    primRef.current!.selectedId = id
    setSelectedId(id)
    primRef.current!.update()
  }

  const chooseTool = (next: ToolId) => {
    if (next !== 'cursor' && next !== 'alert' && !canAddDrawing()) return
    const prim = primRef.current!
    prim.draft = null
    setDraftStage(0)
    if (next !== 'cursor') {
      select(null)
      if (next !== 'alert' && !showDrawings) onShowDrawings(true)
    }
    setTool(next)
    prim.update()
  }

  const openPriceMenu = (clientX: number, clientY: number) => {
    const chart = chartRef.current
    const series = candleRef.current
    const last = candlesRef.current.at(-1)
    const bounds = containerRef.current?.getBoundingClientRect()
    if (!chart || !series || !last || !bounds) return false
    const x = clientX - bounds.left
    const y = clientY - bounds.top
    if (x < 0 || x >= chart.timeScale().width() || y < 0 || y >= chart.paneSize(0).height) return false
    const raw = series.coordinateToPrice(y)
    if (raw === null || !Number.isFinite(raw) || raw <= 0) return false
    const price = +raw.toFixed(priceDecimals(market, last.close))
    if (price <= 0) return false
    setPriceMenu({
      x: Math.max(4, Math.min(clientX, window.innerWidth - 232)),
      y: Math.max(4, Math.min(clientY, window.innerHeight - 176)),
      point: { time: primRef.current?.fromXY(x, y)?.time ?? last.time, price }, market, interval,
    })
    return true
  }
  const openPriceMenuRef = useRef(openPriceMenu)
  openPriceMenuRef.current = openPriceMenu

  const copyDrawing = () => {
    const prim = primRef.current
    const drawing = prim?.drawings.find((item) => item.id === prim.selectedId)
    if (!drawing) return false
    drawingClipboard.set(preferences, { market, drawing: structuredClone(drawing) })
    return true
  }

  const pasteDrawing = (target: Point) => {
    const prim = primRef.current
    const clip = drawingClipboard.get(preferences)
    if (!prim || !clip || clip.market !== market || !candlesRef.current.length) return false
    if (!canAddDrawing()) return false
    const [anchor] = clip.drawing.points
    const delta = target.price - anchor.price
    const timeDelta = target.time - anchor.time
    const points = clip.drawing.points.map((point) => ({ time: point.time + timeDelta, price: point.price + delta }))
    if (points.some((point) => !Number.isFinite(point.price) || point.price <= 0)) return false
    const drawing: Drawing = { ...clip.drawing, id: crypto.randomUUID(), points }
    if (!showDrawings) onShowDrawings(true)
    pushHistory()
    prim.drawings = [...prim.drawings, drawing]
    chooseTool('cursor')
    select(drawing.id)
    persist()
    return true
  }

  const deleteSelected = () => {
    const prim = primRef.current!
    if (!prim.selectedId) return
    pushHistory()
    prim.drawings = prim.drawings.filter((d) => d.id !== prim.selectedId)
    select(null)
    persist()
  }

  const [, setStyleVersion] = useState(0)
  const escapeDrawing = useRef<() => void>(() => {})
  escapeDrawing.current = () => {
    if (primRef.current?.selectedId && !primRef.current.draft) deleteSelected()
    else if (toolRef.current !== 'cursor') chooseTool('cursor')
    else setSelectedAlert(null)
  }
  useEffect(() => {
    if (!active) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || menuOpen ||
          document.querySelector('dialog[open]') ||
          (event.target instanceof HTMLElement && (event.target.isContentEditable ||
            event.target.closest('input,textarea,select')))) return
      if (event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'z') {
        if (undoRef.current.length && primRef.current) {
          event.preventDefault()
          if (!event.repeat) undoDrawing.current()
        }
        return
      }
      if (event.key !== 'Escape') return
      if (toolRef.current === 'cursor' && !primRef.current?.selectedId && !alertSelection) return
      event.preventDefault()
      escapeDrawing.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [active, alertSelection, menuOpen])

  const selectedDrawing = selectedId ? primRef.current?.drawings.find((d) => d.id === selectedId) : undefined
  /** Change the selected drawing. `record: false` for keystrokes (history is taken once on focus). */
  const updateStyle = (patch: Partial<Pick<Drawing, 'color' | 'dashed' | 'text' | 'lineWidth' | 'fontSize'>>, record = true) => {
    const prim = primRef.current!
    const d = prim.drawings.find((dr) => dr.id === prim.selectedId)
    if (!d) return
    if (record) pushHistory()
    Object.assign(d, patch)
    persist()
    setStyleVersion((v) => v + 1)
    prim.update()
  }

  const clearAll = () => {
    const prim = primRef.current!
    if (!prim.drawings.length || !window.confirm('이 종목의 모든 드로잉을 삭제할까요? 실행취소 버튼으로 되돌릴 수 있어요.')) return
    pushHistory()
    prim.drawings = []
    select(null)
    persist()
  }

  // Create the chart once.
  useEffect(() => {
    const el = containerRef.current!
    const appearance = readChartAppearance(el)
    const { colors, layout, grid } = appearance
    candleColors.current = colors
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        ...layout,
      },
      grid,
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 6 },
      localization: { locale: 'ko-KR', priceFormatter: (p: number) => formatPrice(p, marketRef.current) },
    })
    const candles = chart.addSeries(CandlestickSeries, candlePaletteOptions(appearance, false))
    candles.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } })
    lineRef.current = chart.addSeries(LineSeries, { color: '#4f8cff', lineWidth: 2 })
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: 'vol',
      priceFormat: { type: 'volume' },
      lastValueVisible: false,
      priceLineVisible: false,
    })
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })

    const prim = new DrawingsPrimitive(
      () => candlesRef.current,
      () => intervalRef.current,
      (p, ref) => formatPrice(p, marketRef.current, ref),
      () => sourceOf(marketRef.current).candleTzOffset(intervalRef.current),
    )
    candles.attachPrimitive(prim)
    primRef.current = prim

    // Drawing: first click places the start point, second click finishes.
    // We listen to raw pointer events because the chart's own click event drops
    // a second click that lands inside its double-click window.
    const onPoint = (x: number, y: number) => {
      const current = toolRef.current
      if (current === 'cursor') {
        const id = prim.findAt(x, y)
        const alert = id ? undefined : alertsRef.current.find(({ price }) => {
          const coordinate = candles.priceToCoordinate(price)
          return coordinate !== null && Math.abs(coordinate - y) <= 7
        })
        setSelectedAlert(alert ? { id: alert.id, market: marketRef.current, interval: intervalRef.current, x } : null)
        prim.selectedId = id
        setSelectedId(id)
        if (!id && !alert) {
          const hit = zoneOverlayRef.current?.pick(x, y)
          if (hit) setZoneSelection(hit)
        }
        prim.update()
        return
      }
      const raw = prim.fromXY(x, y)
      if (!raw) return
      const pt = magnetRef.current ? prim.snap(raw, y) : raw
      if (current === 'alert') {
        onAlertAtRef.current?.(pt.price)
        toolRef.current = 'cursor'
        setTool('cursor')
        return
      }
      if (!canAddDrawingRef.current()) {
        prim.draft = null
        setDraftStage(0)
        toolRef.current = 'cursor'
        setTool('cursor')
        prim.update()
        return
      }
      if (!prim.draft) {
        prim.draft = { id: crypto.randomUUID(), type: current, points: POINTS_NEEDED[current] === 1 ? [pt] : [pt, pt] }
        if (POINTS_NEEDED[current] > 1) {
          prim.selectedId = null
          setSelectedId(null)
          setDraftStage(1)
          prim.update()
          return
        }
      } else {
        const points = prim.draft.points
        if (current === 'fib-channel' && points.length === 2 && points[0].time === pt.time) return
        points[points.length - 1] = pt
        if (points.length < POINTS_NEEDED[current]) {
          points.push(pt)
          setDraftStage(points.length - 1)
          prim.update()
          return
        }
      }
      const done = prim.draft
      if (done.type === 'text') done.text = ''
      pushHistoryRef.current()
      prim.drawings = [...prim.drawings, done]
      prim.draft = null
      prim.selectedId = done.id
      setSelectedId(done.id)
      if (done.type === 'text') setEditingTextId(done.id)
      setDraftStage(0)
      saveAndNotify(preferences, marketRef.current, prim.drawings, instanceId)
      setDrawCount(prim.drawings.length)
      prim.update()
    }

    /** Pointer position relative to the main price pane, or null when outside it. */
    const local = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      // Only the main price pane (not the price axis or indicator panes).
      if (x < 0 || y < 0 || x > chart.timeScale().width() || y > chart.paneSize(0).height) return null
      return { x, y }
    }

    // Editing: in cursor mode, dragging a selected drawing's handle moves that
    // point; dragging the drawing's body moves the whole drawing.
    let down: { x: number; y: number } | null = null
    // Match Lightweight Charts' long-tap delay and movement threshold.
    const holdDelay = 240
    const holdMovement = 5
    let touchHold: { pointerId: number; started: number; x: number; y: number } | null = null
    let drag: {
      id: string
      index: number | null // control point index, or null to move the whole drawing
      orig: Point[]
      start: { logical: number; price: number }
      moved: boolean
      before: Drawing[] // drawings before the drag, for undo
    } | null = null
    const setChartInteractive = (on: boolean) => chart.applyOptions({ handleScroll: on, handleScale: on })

    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('.chart-latest')) return
      if (e.pointerType === 'touch') {
        lastChartTouch.current = performance.now()
        touchHold = e.isPrimary && toolRef.current === 'cursor' && local(e) &&
          !(e.target instanceof Element && e.target.closest('.chart-mascot'))
          ? { pointerId: e.pointerId, started: performance.now(), x: e.clientX, y: e.clientY } : null
        if (!e.isPrimary) return
      } else {
        lastChartTouch.current = -Infinity
      }
      if (e.target instanceof Element && e.target.closest('.chart-mascot')) {
        down = null
        return
      }
      down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null
      if (!down || toolRef.current !== 'cursor') return
      const pos = local(e)
      if (!pos) return
      const handle = prim.handleAt(pos.x, pos.y)
      const id = handle !== null ? prim.selectedId : prim.findAt(pos.x, pos.y)
      const d = prim.drawings.find((dr) => dr.id === id)
      const start = prim.rawAt(pos.x, pos.y)
      if (!d || !start) return
      drag = { id: d.id, index: handle, orig: d.points.map((p) => ({ ...p })), start, moved: false, before: JSON.parse(JSON.stringify(prim.drawings)) }
      if (prim.selectedId !== d.id) {
        prim.selectedId = d.id
        setSelectedId(d.id)
      }
      setChartInteractive(false) // don't pan the chart while dragging a drawing
      el.setPointerCapture(e.pointerId)
      prim.update()
    }

    const onPointerMove = (e: PointerEvent) => {
      if (touchHold?.pointerId === e.pointerId && performance.now() - touchHold.started < holdDelay &&
          Math.abs(e.clientX - touchHold.x) + Math.abs(e.clientY - touchHold.y) >= holdMovement) touchHold = null
      if (e.pointerType === 'touch' && !e.isPrimary) return
      if (!drag) return
      const d = prim.drawings.find((dr) => dr.id === drag!.id)
      if (!d) return
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      if (drag.index !== null) {
        const raw = prim.fromXY(x, y)
        if (!raw) return
        const pt = magnetRef.current ? prim.snap(raw, y) : raw
        d.points = d.points.map((p, i) => (i === drag!.index ? pt : p))
      } else {
        const cur = prim.rawAt(x, y)
        if (!cur) return
        d.points = prim.shift(drag.orig, Math.round(cur.logical - drag.start.logical), cur.price - drag.start.price)
      }
      drag.moved = true
      prim.update()
    }

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        lastChartTouch.current = performance.now()
        if (!e.isPrimary) return
      }
      const held = touchHold?.pointerId === e.pointerId && performance.now() - touchHold.started >= holdDelay
      touchHold = null
      if (drag) {
        const { moved, before } = drag
        drag = null
        setChartInteractive(true)
        if (moved) {
          down = null
          pushHistoryRef.current(before)
          saveAndNotify(preferences, marketRef.current, prim.drawings, instanceId)
          return
        }
      }
      if (held && e.type === 'pointerup' && openPriceMenuRef.current(e.clientX, e.clientY)) {
        down = null
        return
      }
      if (!down || e.button !== 0) return
      const dragged = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 // panning, not a click
      down = null
      if (dragged || e.type === 'pointercancel') return
      const pos = local(e)
      if (pos) onPoint(pos.x, pos.y)
    }
    let logOffset: number | undefined
    const onWheel = (event: WheelEvent) => {
      const bounds = el.getBoundingClientRect()
      const x = event.clientX - bounds.left
      const y = event.clientY - bounds.top
      if (!event.deltaY) return

      const rsi = groupsRef.current.find(group => group.id === 'rsi')
      const rsiBounds = rsi ? chart.panes()[rsi.pane]?.getHTMLElement()?.getBoundingClientRect() : undefined
      if (!event.ctrlKey && rsi && rsiBounds && event.clientY >= rsiBounds.top && event.clientY < rsiBounds.bottom) {
        event.preventDefault()
        event.stopPropagation()
        const scale = chart.priceScale('right', rsi.pane)
        const range = scale.getVisibleRange()
        if (!range) return
        const span = range.to - range.from
        if (!Number.isFinite(span) || span <= 0) return
        const nextSpan = Math.max(5, Math.min(100, span * (event.deltaY < 0 ? 1 / 1.12 : 1.12)))
        if (nextSpan === 100) {
          scale.setAutoScale(true)
          return
        }
        const pointerValue = rsi.series.at(-1)?.coordinateToPrice(event.clientY - rsiBounds.top)
        const anchor = Math.max(0, Math.min(1, ((pointerValue ?? (range.from + span / 2)) - range.from) / span))
        const from = Math.max(0, Math.min(100 - nextSpan, range.from + (span - nextSpan) * anchor))
        scale.setVisibleRange({ from, to: from + nextSpan })
        return
      }

      if (x < chart.timeScale().width() || y < 0 || y >= chart.paneSize(0).height) return
      event.preventDefault()
      event.stopPropagation()
      const scale = candles.priceScale()
      const range = scale.getVisibleRange()
      if (!range) return
      let { from, to } = range
      if (scale.options().mode === PriceScaleMode.Logarithmic) {
        const width = to - from
        if (!logOffset || scale.options().autoScale) {
          logOffset = width > 1e-15 && width < 1 ? 4 + Math.ceil(-Math.log10(width)) : 4
        }
        // Lightweight Charts reads log ranges in prices but writes in scale coordinates.
        const offset = logOffset
        const toLog = (price: number) => Math.sign(price) * (Math.log10(Math.abs(price) + 10 ** -offset) + offset)
        from = toLog(from)
        to = toLog(to)
      }
      const width = to - from
      if (!Number.isFinite(width) || width <= 0) return
      const center = from + width / 2
      const halfWidth = width / 2 * (event.deltaY < 0 ? 1 / 1.12 : 1.12)
      const next = { from: center - halfWidth, to: center + halfWidth }
      if (Number.isFinite(next.from) && Number.isFinite(next.to) && next.from < next.to) {
        scale.setVisibleRange(next)
      }
    }
    el.addEventListener('wheel', onWheel, { capture: true, passive: false })
    el.addEventListener('pointerdown', onPointerDown, true)
    el.addEventListener('pointermove', onPointerMove, true)
    el.addEventListener('pointerup', onPointerUp, true)
    el.addEventListener('pointercancel', onPointerUp, true)

    chart.subscribeCrosshairMove((param) => {
      if (prim.draft && param.point && (param.paneIndex ?? 0) === 0) {
        const pt = prim.fromXY(param.point.x, param.point.y)
        if (pt) {
          prim.draft.points[prim.draft.points.length - 1] = pt
          prim.update()
        }
      }
      const bars = candlesRef.current
      hoveringRef.current = param.time !== undefined
      if (!bars.length) return
      let i = bars.length - 1
      if (param.time !== undefined) {
        const t = (param.time as number) - KST_OFFSET
        const j = bars.findIndex((b) => b.time === t)
        if (j >= 0) i = j
      }
      setLegend(legendAt(bars, i))
    })

    chartRef.current = chart
    const timeScale = chart.timeScale()
    const updatePriceGutter = (width: number) => {
      if (width <= 0) return
      el.parentElement?.style.setProperty('--chart-price-gutter', `${Math.max(0, el.clientWidth - width)}px`)
    }
    timeScale.subscribeSizeChange(updatePriceGutter)
    updatePriceGutter(timeScale.width())
    candleRef.current = candles
    swingMarkersRef.current = createSeriesMarkers(candles)
    zoneOverlayRef.current = priceZoneOverlay(chart, candles)
    volumeMarkersRef.current = createSeriesMarkers(volume, [], { autoScale: false })
    volumeRef.current = volume
    return () => {
      el.removeEventListener('wheel', onWheel, true)
      el.removeEventListener('pointerdown', onPointerDown, true)
      el.removeEventListener('pointermove', onPointerMove, true)
      el.removeEventListener('pointerup', onPointerUp, true)
      el.removeEventListener('pointercancel', onPointerUp, true)
      chart.remove()
      swingMarkersRef.current = null
      zoneOverlayRef.current = null
      chartRef.current = null
      primRef.current = null
      groupsRef.current = []
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    const pane = chart?.panes()[0]
    if (!showChristmasBackground || !chart || !pane) return
    const image = new Image()
    const primitive: IPanePrimitive<Time> = {
      paneViews: () => [{
        zOrder: () => 'bottom',
        renderer: () => ({
          draw: target => target.useMediaCoordinateSpace(({ context, mediaSize }) => {
            const top = mediaSize.width < 500 ? Math.min(27, mediaSize.height * .12) : 0
            context.save()
            context.globalAlpha = top ? .48 : .56
            drawChartBackdrop(context, image, mediaSize.width, mediaSize.height - top, top)
            context.restore()
          }),
        }),
      }],
    }
    let attached = false
    image.onload = () => {
      if (chartRef.current !== chart) return
      pane.attachPrimitive(primitive)
      attached = true
    }
    image.src = christmasBackdrop
    return () => {
      image.onload = null
      if (attached && chartRef.current === chart) pane.detachPrimitive(primitive)
    }
  }, [showChristmasBackground])

  useEffect(() => {
    const drawings = primRef.current
    if (!drawings) return
    drawings.visible = showDrawings
    if (!showDrawings) {
      drawings.draft = null
      drawings.selectedId = null
      setDraftStage(0)
      setSelectedId(null)
      setEditingTextId(null)
      if (toolRef.current !== 'alert') {
        toolRef.current = 'cursor'
        setTool('cursor')
      }
    }
    drawings.update()
  }, [showDrawings])

  useEffect(() => {
    zoneOverlayRef.current?.setVisible(showBuyZones, showSellZones)
    setZoneSelection(selected => selected && (selected.side === 'support' ? showBuyZones : showSellZones) ? selected : undefined)
  }, [showBuyZones, showSellZones])

  useEffect(() => {
    swingsEnabled.current = showSwings
    renderSwings()
  }, [showSwings])

  useEffect(() => {
    volumeSpikesEnabled.current = showVolumeSpikes
    volumeMarkersRef.current?.setMarkers(showVolumeSpikes ? volumeSpikes.current : [])
  }, [showVolumeSpikes])

  const isBitcoin = baseOf(market) === 'BTC'
  const showHalvingWindow = interval === '1W' || interval === '1M'
  useEffect(() => {
    const chart = chartRef.current
    const series = candleRef.current
    if (!isBitcoin || !showHalvings || !chart || !series) return
    const offset = sourceOf(market).candleTzOffset(interval)
    const times = BTC_HALVINGS_MS.map(value => toTime(bucketStart(value, interval, offset)))
    const primitive: ISeriesPrimitive<Time> = {
      paneViews: () => [{
        zOrder: () => 'bottom',
        renderer: () => ({
          draw: target => target.useMediaCoordinateSpace(({ context, mediaSize }) => {
            context.save()
            context.strokeStyle = newspaper ? '#665d51' : '#fff'
            context.lineWidth = 1
            context.beginPath()
            for (const time of times) {
              const x = chart.timeScale().timeToCoordinate(time)
              if (x === null || x < 0 || x >= mediaSize.width) continue
              context.moveTo(x, 0)
              context.lineTo(x, mediaSize.height)
            }
            context.stroke()
            if (showHalvingWindow) {
              const scale = chart.timeScale()
              const coordinates = NEXT_HALVING_WINDOW.map(time => {
                const index = primRef.current?.timeToLogical(time)
                if (index == null) return null
                const floor = Math.floor(index)
                const left = scale.logicalToCoordinate(floor as Logical)
                const right = scale.logicalToCoordinate((floor + 1) as Logical)
                return left === null || right === null ? null : left + (right - left) * (index - floor)
              })
              const [start, end] = coordinates
              if (start !== null && end !== null && end > 0 && start < mediaSize.width && end > start) {
                context.fillStyle = newspaper ? 'rgba(102, 93, 81, .10)' : 'rgba(255, 255, 255, .08)'
                context.fillRect(start, 0, end - start, mediaSize.height)
                context.setLineDash([5, 4])
                context.beginPath()
                for (const x of coordinates) {
                  if (x === null) continue
                  context.moveTo(x, 0)
                  context.lineTo(x, mediaSize.height)
                }
                context.stroke()
                context.font = '12px system-ui, sans-serif'
                context.fillStyle = newspaper ? '#423831' : '#fff'
                const labelWidth = context.measureText(NEXT_HALVING_LABEL).width
                context.fillText(NEXT_HALVING_LABEL, Math.max(4, Math.min(start + 5, mediaSize.width - labelWidth - 4)), 42)
              }
            }
            context.restore()
          }),
        }),
      }],
    }
    series.attachPrimitive(primitive)
    return () => { if (chartRef.current === chart) series.detachPrimitive(primitive) }
  }, [interval, isBitcoin, market, newspaper, showHalvings, showHalvingWindow])

  const jumpToHalvingWindow = () => {
    const end = primRef.current?.timeToLogical(NEXT_HALVING_WINDOW[1])
    const last = candlesRef.current.length - 1
    if (end == null || last < 0) return
    chartRef.current?.timeScale().setVisibleLogicalRange({ from: Math.max(0, last - 36), to: Math.max(last + 6, end + 3) })
  }

  useEffect(() => {
    const chart = chartRef.current
    const series = candleRef.current
    if (!sync || !chart || !series) return
    const scale = chart.timeScale()
    const crosshair = (event: Event) => {
      const { source, time } = (event as CustomEvent<{ source: IChartApi; time?: UTCTimestamp }>).detail
      if (source === chart) return
      const bars = candlesRef.current
      const utc = time === undefined ? NaN : time - KST_OFFSET
      let low = 0
      let high = bars.length
      while (low < high) {
        const mid = (low + high) >>> 1
        if (bars[mid].time <= utc) low = mid + 1
        else high = mid
      }
      const bar = bars[low - 1]
      const inside = !!bar && utc < shiftBucket(bar.time, interval, 1, sourceOf(marketRef.current).candleTzOffset(interval))
      if (inside) {
        chart.setCrosshairPosition(bar.close, toTime(bar.time), series)
        setLegend(legendAt(bars, low - 1))
      } else {
        chart.clearCrosshairPosition()
        if (bars.length) setLegend(legendAt(bars, bars.length - 1))
      }
      hoveringRef.current = inside
    }
    const rangeChanged = () => {
      const range = scale.getVisibleRange()
      if (active && range) sync.dispatchEvent(new CustomEvent('range', { detail: range }))
    }
    const receiveRange = (event: Event) => {
      const range = (event as CustomEvent<NonNullable<ReturnType<typeof scale.getVisibleRange>>>).detail
      if (!active && candlesRef.current.length && range.from < range.to) scale.setVisibleRange(range)
    }
    const sendCrosshair = (param: { time?: unknown; sourceEvent?: unknown }) => {
      if (param.sourceEvent) sync.dispatchEvent(new CustomEvent('crosshair', {
        detail: { source: chart, time: typeof param.time === 'number' ? param.time : undefined },
      }))
    }
    const el = chart.chartElement()
    const clearCrosshair = () => sync.dispatchEvent(new CustomEvent('crosshair', { detail: { source: chart } }))
    el.addEventListener('pointerleave', clearCrosshair)
    chart.subscribeCrosshairMove(sendCrosshair)
    scale.subscribeVisibleTimeRangeChange(rangeChanged)
    sync.addEventListener('crosshair', crosshair)
    sync.addEventListener('range', receiveRange)
    return () => {
      el.removeEventListener('pointerleave', clearCrosshair)
      if (chartRef.current === chart) {
        chart.unsubscribeCrosshairMove(sendCrosshair)
        scale.unsubscribeVisibleTimeRangeChange(rangeChanged)
      }
      sync.removeEventListener('crosshair', crosshair)
      sync.removeEventListener('range', receiveRange)
    }
  }, [active, interval, sync])

  // Retheme the mounted chart in place so the current range and drawings survive.
  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const appearance = readChartAppearance(element)
    const { colors, layout, grid } = appearance
    candleColors.current = colors
    chartRef.current?.applyOptions({ layout, grid })
    zoneOverlayRef.current?.setNewspaper(newspaper)
    candleRef.current?.applyOptions(candlePaletteOptions(appearance, kind === 'line'))
    volumeRef.current?.setData(candlesRef.current.map(bar => volumeBar(bar, colors)))
  }, [newspaper, kind])

  // Price scale: normal / logarithmic / percentage.
  useEffect(() => {
    candleRef.current?.priceScale().applyOptions({ mode: SCALE_MODE[scaleMode], autoScale: true })
    writePref('chartview:scale', scaleMode)
  }, [scaleMode])

  // Magnet: crosshair snaps to OHLC, and drawings snap when placed or dragged.
  useEffect(() => {
    chartRef.current?.applyOptions({ crosshair: { mode: magnet ? CrosshairMode.Magnet : CrosshairMode.Normal } })
    writePref('chartview:magnet', magnet ? 'on' : 'off')
  }, [magnet])

  // Clock for the bar-close countdown.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  // Active price alerts for this market as dashed price lines.
  useEffect(() => {
    const series = candleRef.current!
    const lines = alertPrices.map(({ id, price }) =>
      series.createPriceLine({
        price,
        color: '#f5b301',
        lineWidth: id === highlightedAlert ? 2 : 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: '알림',
      }),
    )
    return () => lines.forEach((l) => series.removePriceLine(l))
  }, [alertPrices, highlightedAlert])

  useEffect(() => {
    const actions = alertActionsRef.current
    const container = containerRef.current
    const series = candleRef.current
    const chart = chartRef.current
    if (!actions || !container || !series || !chart || !alertSelection || !selectedAlert) return

    const updateAllViews = () => {
      const y = series.priceToCoordinate(alertSelection.price)
      const width = chart.timeScale().width()
      actions.style.visibility = y === null || y < 0 || y > chart.paneSize(0).height ? 'hidden' : 'visible'
      if (y === null) return
      const half = actions.offsetWidth / 2
      const x = Math.max(half + 4, Math.min(width - half - 4, selectedAlert.x))
      actions.style.left = (container.offsetLeft + x) + 'px'
      const above = y >= actions.offsetHeight + 6
      actions.style.top = (container.offsetTop + y + (above ? -6 : 6)) + 'px'
      actions.style.transform = above ? 'translate(-50%, -100%)' : 'translateX(-50%)'
    }
    const anchor = { updateAllViews }
    series.attachPrimitive(anchor)
    updateAllViews()
    return () => series.detachPrimitive(anchor)
  }, [alertSelection, selectedAlert, tool])

  // Another chart (same market, other cell) changed the drawings: reload them here.
  useEffect(() => {
    const onChange = (e: Event) => {
      const { preferences: store, market: m, source } = (e as CustomEvent<{ preferences: Preferences; market: string; source: string }>).detail
      if (store !== preferences || source === instanceId || m !== marketRef.current) return
      const prim = primRef.current
      if (!prim) return
      prim.drawings = loadDrawings(preferences, m, drawingLimit)
      prim.draft = null
      if (!prim.drawings.some((d) => d.id === prim.selectedId)) {
        prim.selectedId = null
        setSelectedId(null)
      }
      undoRef.current = []
      redoRef.current = []
      setDrawCount(prim.drawings.length)
      setHistoryVersion((v) => v + 1)
      prim.update()
    }
    window.addEventListener(DRAWINGS_EVENT, onChange)
    return () => window.removeEventListener(DRAWINGS_EVENT, onChange)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawingLimit, instanceId, preferences])

  // Each market keeps its own drawings.
  useEffect(() => {
    const prim = primRef.current!
    prim.drawings = loadDrawings(preferences, market, drawingLimit)
    undoRef.current = []
    redoRef.current = []
    setHistoryVersion((v) => v + 1)
    prim.draft = null
    prim.selectedId = null
    setSelectedId(null)
    setDraftStage(0)
    setDrawCount(prim.drawings.length)
    prim.update()
  }, [drawingLimit, market, preferences])

  // (Re)build indicator series whenever the selection or price precision changes.
  useEffect(() => {
    const chart = chartRef.current!
    for (const g of groupsRef.current) g.series.forEach((s) => chart.removeSeries(s))
    while (chart.panes().length > 1) chart.removePane(chart.panes().length - 1)

    // Keep a stable order regardless of click order.
    const ordered = INDICATORS.filter((d) => indicators.includes(d.id))
    let nextPane = 1
    const isClosed = rsiDivergence ? (bar: Candle) => {
      const currentInterval = intervalRef.current
      const offset = sourceOf(marketRef.current).candleTzOffset(currentInterval)
      return Date.now() >= shiftBucket(bar.time, currentInterval, 1, offset) * 1000
    } : undefined
    const built = ordered.map((d) => buildIndicator(d.id, chart, d.pane === 'overlay' ? 0 : nextPane++,
      precision, indicatorParams, rsiShading, isClosed))
    const panes = chart.panes()
    // Relative sizes (not pixels) so the split survives window resizes:
    // price pane ≈ 4 parts, each indicator pane 1 part.
    panes[0]?.setStretchFactor(4)
    for (let i = 1; i < panes.length; i++) panes[i].setStretchFactor(1)

    groupsRef.current = built
    setGroups(built)
    built.forEach((g) => g.render(candlesRef.current, false))
  }, [indicators, precision, indicatorParams, rsiShading, rsiDivergence])

  // Load data and render the selected chart type.
  useEffect(() => {
    const chart = chartRef.current!
    const candleSeries = candleRef.current!
    const lineSeries = lineRef.current!
    const volumeSeries = volumeRef.current!
    const timeScale = chart.timeScale()
    const source = sourceOf(market)
    let cancelled = false
    let loadingMore = false
    let reachedStart = false
    let displayed: Candle[] = []
    const lineMode = kind === 'line'
    candleSeries.applyOptions({
      borderVisible: !lineMode, wickVisible: !lineMode, priceLineVisible: !lineMode, lastValueVisible: !lineMode,
    })

    const volBar = (c: Candle) => volumeBar(c, candleColors.current)
    const updateLatestVisibility = () => {
      const last = candlesRef.current.at(-1)
      const width = timeScale.width()
      const x = last ? timeScale.timeToCoordinate(toTime(last.time)) : null
      // Use the bar's full horizontal slot so partially visible candles never trigger the button.
      const halfBar = x === null ? 0 : timeScale.options().barSpacing / 2
      setAwayFromLatest(x !== null && width > 0 && (x + halfBar <= 0 || x - halfBar >= width))
    }
    const volumeMarkers = volumeMarkersRef.current!
    const spikeAt = (bars: Candle[], index: number) => {
      if (index < 20) return false
      const average = bars.slice(index - 20, index).reduce((sum, bar) => sum + bar.volume, 0) / 20
      return average > 0 && bars[index].volume >= average * 2
    }
    const spike = (bar: Candle) => ({
      time: toTime(bar.time), position: 'aboveBar' as const, shape: 'circle' as const,
      size: 0, color: '#ffd43b', text: '★',
    })
    const ohlcBar = (c: Candle) => ({ time: toTime(c.time), open: c.open, high: c.high, low: c.low, close: c.close })
    let higher: Zone[] = []
    let higherBucket: number | undefined
    const renderZones = () => {
      if (!signedIn) return
      const overlay = zoneOverlayRef.current
      if (!overlay) return
      const all = priceZones(candlesRef.current, { showPending: true, limit: Infinity })
      const visible = [...all.filter(zone => zone.side === 'support').slice(0, 2),
        ...all.filter(zone => zone.side === 'resistance').slice(0, 2)]
      if (higherInterval && candlesRef.current.length) {
        const bucket = bucketStart(Date.now(), higherInterval, source.candleTzOffset(higherInterval))
        if (bucket !== higherBucket) {
          higherBucket = bucket
          higher = []
          source.fetchCandles(market, higherInterval, bucket)
            .then(async (initial) => {
              const older = !cancelled && initial.length >= 200
                ? await source.fetchCandles(market, higherInterval, initial[0].time).catch(() => [])
                : []
              if (cancelled || higherBucket !== bucket) return
              const closed = [...older.filter(bar => bar.time < initial[0].time), ...initial].filter(bar => bar.time < bucket)
              const last = closed.at(-1)
              higher = last ? priceZones([...closed, { ...last, time: bucket }]) : []
              renderZones()
            })
            .catch(() => {})
        }
      }
      overlay.update(visible, higher, higherLabel)
      setZoneData({ all, visible, higher })
    }

    const renderAll = () => {
      const bars = candlesRef.current
      displayed = []
      if (kind === 'heikin') {
        for (const bar of bars) displayed.push(heikinAshi(bar, displayed.at(-1)))
      }
      candleSeries.setData((kind === 'heikin' ? displayed : bars).map(ohlcBar))
      lineSeries.setData(lineMode ? bars.map((bar) => ({ time: toTime(bar.time), value: bar.close })) : [])
      volumeSeries.setData(bars.map(volBar))
      updateLatestVisibility()
      volumeSpikes.current = bars.flatMap((bar, index) => spikeAt(bars, index) ? [spike(bar)] : [])
      volumeMarkers.setMarkers(volumeSpikesEnabled.current ? volumeSpikes.current : [])
      groupsRef.current.forEach((g) => g.render(bars, false))
      renderSwings()
      renderZones()
    }

    // Live trades can arrive dozens of times a second; draw at most once per frame.
    let frame = 0
    let newBar = false
    const renderLast = () => {
      frame = 0
      const bars = candlesRef.current
      const last = bars[bars.length - 1]
      if (newBar && kind === 'heikin') {
        renderAll()
      } else {
        const index = bars.length - 1
        if (kind === 'heikin') displayed[index] = heikinAshi(last, displayed[index - 1])
        candleSeries.update(ohlcBar(kind === 'heikin' ? displayed[index] : last))
        if (lineMode) lineSeries.update({ time: toTime(last.time), value: last.close })
        volumeSeries.update(volBar(last))
        const spikes = volumeSpikes.current
        const liveMarked = spikes.at(-1)?.time === toTime(last.time)
        const liveSpike = spikeAt(bars, index)
        if (liveMarked !== liveSpike) {
          volumeSpikes.current = liveSpike ? [...spikes, spike(last)] : spikes.slice(0, -1)
          if (volumeSpikesEnabled.current) volumeMarkers.setMarkers(volumeSpikes.current)
        }
        groupsRef.current.forEach((g) => g.render(bars, !newBar))
        if (newBar) {
          updateLatestVisibility()
          renderSwings()
          renderZones()
        }
      }
      newBar = false
      // Keep the OHLC legend on the live candle unless the user is hovering another bar.
      if (!hoveringRef.current) setLegend(legendAt(bars, bars.length - 1))
    }
    const scheduleRender = (isNewBar: boolean) => {
      newBar ||= isNewBar
      if (!frame) frame = requestAnimationFrame(renderLast)
    }

    setStatus('loading')
    setZoneSelection(undefined)
    candlesRef.current = []
    renderAll()

    // Warm up MA200 after the initial paint and fetch more history on scroll.
    const loadOlder = () => {
      if (loadingMore || reachedStart) return
      const bars = candlesRef.current
      if (!bars.length) return
      loadingMore = true
      source
        .fetchCandles(market, interval, bars[0].time)
        .then((older) => {
          if (cancelled) return
          const fresh = older.filter((c) => c.time < bars[0].time)
          if (!fresh.length) {
            reachedStart = true
            return
          }
          const visible = chart.timeScale().getVisibleLogicalRange()
          candlesRef.current = [...fresh, ...candlesRef.current]
          renderAll()
          setLegend(current => current && { ...current, index: current.index + fresh.length })
          if (visible) {
            chart.timeScale().setVisibleLogicalRange({
              from: visible.from + fresh.length,
              to: visible.to + fresh.length,
            })
          }
        })
        .catch(() => {})
        .finally(() => {
          // brief pause to respect exchange rate limits
          setTimeout(() => (loadingMore = false), 300)
        })
    }
    const onRange = (range: { from: number; to: number } | null) => {
      updateLatestVisibility()
      if (range && range.from <= 15) loadOlder()
    }
    timeScale.subscribeVisibleLogicalRangeChange(onRange)
    timeScale.subscribeSizeChange(updateLatestVisibility)

    source.fetchCandles(market, interval)
      .then((bars) => {
        if (cancelled) return
        candlesRef.current = bars
        candleSeries.priceScale().setAutoScale(true)
        const precision = priceDecimals(market, bars.at(-1)?.close ?? 1)
        const priceFormat = { type: 'price' as const, precision, minMove: 1 / 10 ** precision }
        candleSeries.applyOptions({ priceFormat })
        lineSeries.applyOptions({ priceFormat })
        setPrecision(precision)
        renderAll()
        chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, bars.length - 120), to: bars.length + 6 })
        setLegend(bars.length ? legendAt(bars, bars.length - 1) : null)
        setStatus('ready')
        if (bars.length >= 200) loadOlder()
      })
      .catch(() => !cancelled && setStatus('error'))

    // Live updates. Coins stream trades and we build the current candle;
    // US stocks deliver ready-made bars (polled), which we merge by time.
    const onTrade = (t: { code: string; trade_price: number; trade_volume: number; trade_timestamp: number }) => {
      const bars = candlesRef.current
      if (cancelled || !bars.length || t.code !== market) return
      const start = bucketStart(t.trade_timestamp, interval, source.candleTzOffset(interval))
      const last = bars[bars.length - 1]
      if (start < last.time) return
      if (start > last.time) {
        bars.push({ time: start, open: t.trade_price, high: t.trade_price, low: t.trade_price, close: t.trade_price, volume: t.trade_volume })
        scheduleRender(true)
      } else {
        last.high = Math.max(last.high, t.trade_price)
        last.low = Math.min(last.low, t.trade_price)
        last.close = t.trade_price
        last.volume += t.trade_volume
        scheduleRender(false)
      }
    }
    const onBar = (bar: Candle) => {
      const bars = candlesRef.current
      if (cancelled || !bars.length) return
      const last = bars[bars.length - 1]
      if (bar.time > last.time) {
        bars.push(bar)
        scheduleRender(true)
      } else if (bar.time === last.time) {
        bars[bars.length - 1] = bar
        scheduleRender(false)
      } else {
        // An earlier bar was revised (e.g. finalized late): patch it and redraw everything.
        const i = bars.findIndex((b) => b.time === bar.time)
        if (i >= 0) {
          bars[i] = bar
          renderAll()
        }
      }
    }
    const unsubscribe = source.subscribeBars
      ? source.subscribeBars(market, interval, onBar)
      : (source.subscribeTrades?.(market, onTrade) ?? (() => {}))

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      unsubscribe()
      timeScale.unsubscribeVisibleLogicalRangeChange(onRange)
      timeScale.unsubscribeSizeChange(updateLatestVisibility)
    }
  }, [market, interval, kind, higherInterval, higherLabel, signedIn])

  const bar = legend?.bar
  const up = bar ? bar.close >= bar.open : true
  const change = bar && legend?.prevClose ? ((bar.close - legend.prevClose) / legend.prevClose) * 100 : null
  const legendIndex = legend?.index ?? -1

  // Time left in the current bar. US stocks only while trading (App also catches
  // holidays from the last trade time) and only for intraday bars.
  const source = sourceOf(market)
  const isUs = source.id === 'us'
  const countdownSec =
    !marketOpen || (isUs && ['4h', '1D', '1W', '1M'].includes(interval))
      ? null
      : shiftBucket(bucketStart(now, interval, source.candleTzOffset(interval)), interval, 1, source.candleTzOffset(interval)) - now / 1000

  // Top offset (px) of each indicator pane, for its own legend.
  const paneTop = (pane: number) => {
    const c = chartRef.current
    if (!c) return 0
    let top = 0
    // Panes can lag behind the indicator list, and a chart that is being torn down
    // (layout change, hot reload) throws from paneSize — never let that break rendering.
    try {
      const count = c.panes().length
      for (let k = 0; k < Math.min(pane, count); k++) top += c.paneSize(k).height + 1
    } catch {
      return 0
    }
    return top
  }
  const fmtValue = (v: number | null, kind: 'price' | 'plain', ref?: number) =>
    v === null ? '-' : kind === 'price' ? formatPrice(v, market, ref) : v.toFixed(2)
  const refPrice = bar?.close
  return (
    <div className="chart-wrap">
      <DrawingToolbar
        tool={tool}
        onTool={chooseTool}
        showDrawings={showDrawings}
        onToggleDrawings={() => onShowDrawings(!showDrawings)}
        canDelete={selectedId !== null}
        onDelete={deleteSelected}
        canClear={drawCount > 0}
        onClear={clearAll}
        magnet={magnet}
        onToggleMagnet={() => setMagnet((m) => !m)}
        canUndo={undoRef.current.length > 0}
        canRedo={redoRef.current.length > 0}
        onUndo={undo}
        onRedo={redo}
      />
      <div className={`chart-area ${tool !== 'cursor' ? 'drawing' : ''}`}>
      {onToggleFullscreen && (
        <button type="button" className="chart-expand"
          aria-label={fullscreen ? '전체화면 닫기' : '차트 전체화면'}
          data-tooltip={fullscreen ? '전체화면 닫기' : '차트 전체화면'}
          aria-pressed={fullscreen}
          onClick={onToggleFullscreen}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={fullscreen
              ? 'M4 9h5V4 M20 9h-5V4 M4 15h5v5 M20 15h-5v5'
              : 'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5'} />
          </svg>
        </button>
      )}
      {tool !== 'cursor' && !selectedDrawing && (
        <div className="draw-hint">
          {draftStage
            ? draftStage === 2 ? '채널 폭을 정할 지점을 클릭하세요' : '끝 지점을 클릭하세요'
            : tool === 'alert'
              ? '알림을 받을 가격을 클릭하세요'
              : tool === 'text'
                ? '메모를 남길 위치를 클릭하세요'
              : tool === 'hline'
                ? '가격 위치를 클릭하세요'
                : '시작 지점을 클릭하세요'}{' '}
          · 선택 도구로 취소
        </div>
      )}
      {tool === 'cursor' && alertSelection && (
        <div ref={alertActionsRef} className="alert-line-actions">
          <button type="button" className="tb-btn" onClick={() => {
            onRemoveAlert(alertSelection.id)
            setSelectedAlert(null)
          }}>가격 알림 삭제</button>
        </div>
      )}
      {selectedDrawing && (
        <div className="draw-props" role="toolbar" aria-label="드로잉 스타일">
          {selectedDrawing.type === 'text' && (
            <>
              <textarea
                key={selectedDrawing.id}
                className="memo-input"
                rows={1}
                placeholder={TEXT_PLACEHOLDER}
                aria-label="메모 내용"
                autoFocus={editingTextId === selectedDrawing.id}
                defaultValue={selectedDrawing.text ?? ''}
                onFocus={() => (textRecordedRef.current = null)}
                onBlur={() => (textRecordedRef.current = null)}
                onChange={(e) => {
                  // One undo step per editing session: record before the first keystroke.
                  if (textRecordedRef.current !== selectedDrawing.id) {
                    pushHistory()
                    textRecordedRef.current = selectedDrawing.id
                  }
                  updateStyle({ text: e.target.value }, false)
                }}
                onKeyDown={(e) => {
                  // Enter finishes, Shift+Enter adds a line; Esc leaves the box.
                  if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
                    e.preventDefault()
                    setEditingTextId(null)
                    ;(e.target as HTMLTextAreaElement).blur()
                  }
                }}
              />
              <span className="draw-sep-v" />
            </>
          )}
          {selectedDrawing.type !== 'fib' && (
            <>
              {DRAW_COLORS.map((c) => (
                <button
                  key={c}
                  className={`swatch ${colorOf(selectedDrawing) === c ? 'on' : ''}`}
                  style={{ background: c }}
                  title={c}
                  aria-label={`색상 ${c}`}
                  onClick={() => updateStyle({ color: c })}
                />
              ))}
              {selectedDrawing.type !== 'text' && (
                <>
                  <span className="draw-sep-v" />
                  <button
                    className={`tb-btn ${!selectedDrawing.dashed ? 'on' : ''}`}
                    onClick={() => updateStyle({ dashed: false })}
                  >
                    실선
                  </button>
                  <button
                    className={`tb-btn ${selectedDrawing.dashed ? 'on' : ''}`}
                    onClick={() => updateStyle({ dashed: true })}
                  >
                    점선
                  </button>
                </>
              )}
              <span className="draw-sep-v" />
            </>
          )}
          {selectedDrawing.type !== 'text' && selectedDrawing.type !== 'measure' && (
            <select className="tb-btn draw-width" aria-label="선 두께"
              value={selectedDrawing.lineWidth ?? defaultDrawingWidth(selectedDrawing.type)}
              onChange={(event) => updateStyle({ lineWidth: Number(event.target.value) })}>
              {DRAW_WIDTHS.map((width) => <option key={width} value={width}>{width} px</option>)}
            </select>
          )}
          {selectedDrawing.type === 'text' && (
            <select className="tb-btn draw-width" aria-label="글자 크기"
              value={selectedDrawing.fontSize ?? DEFAULT_TEXT_SIZE}
              onChange={(event) => updateStyle({ fontSize: Number(event.target.value) })}>
              {TEXT_SIZES.map((size) => <option key={size} value={size}>{size} px</option>)}
            </select>
          )}
          <button className="tb-btn" onClick={deleteSelected}>
            삭제
          </button>
        </div>
      )}
      <div className="chart-legend-panel" data-expanded={legendExpanded}>
        <div id={legendId} className="chart-legend">
          {bar && (
            <>
              <span>시 <b className={up ? 'up' : 'down'}>{formatPrice(bar.open, market)}</b></span>
              <span>고 <b className={up ? 'up' : 'down'}>{formatPrice(bar.high, market)}</b></span>
              <span>저 <b className={up ? 'up' : 'down'}>{formatPrice(bar.low, market)}</b></span>
              <span>종 <b className={up ? 'up' : 'down'}>{formatPrice(bar.close, market)}</b></span>
              {change !== null && (
                <b className={change >= 0 ? 'up' : 'down'}>
                  {change >= 0 ? '+' : ''}
                  {change.toFixed(2)}%
                </b>
              )}
              <span>거래량 <b>{bar.volume.toLocaleString('ko-KR', { maximumFractionDigits: 3 })}</b></span>
              {countdownSec !== null && (
                <span className="countdown" title="현재 봉 마감까지 남은 시간">
                  ⏱ <b>{fmtCountdown(countdownSec)}</b>
                </span>
              )}
            </>
          )}
          {groups
            .filter((g) => g.pane === 0)
            .map((g) => (
              <div className="ind" key={g.id}>
                {g.id === 'bb' && <span style={{ color: g.legend[0].color }}>{g.title}</span>}
                {g.valuesAt(legendIndex).map((v) => (
                  <span key={v.label} style={{ color: v.color }}>
                    {v.label} <b>{fmtValue(v.value, v.kind, refPrice)}</b>
                  </span>
                ))}
              </div>
            ))}
        </div>
        <button type="button" className="ctrl-btn chart-legend-toggle" aria-controls={legendId}
          aria-label={(legendExpanded ?? true) ? '차트 값 접기' : '차트 값 펼치기'}
          aria-expanded={legendExpanded ?? true}
          onClick={() => setLegendExpanded((shown) => !(shown ?? true))}>
          {(legendExpanded ?? true) ? '−' : '+'}
        </button>
      </div>
      {groups
        .filter((g) => g.pane > 0)
        .map((g) => (
          <div className="pane-legend" key={g.id} style={{ top: paneTop(g.pane) + 4 }}>
            <span className="pane-title">{g.title}</span>
            {g.valuesAt(legendIndex).map((v) => (
              <span key={v.label} style={{ color: v.color }}>
                {g.valuesAt(legendIndex).length > 1 && `${v.label} `}
                <b>{fmtValue(v.value, v.kind, refPrice)}</b>
              </span>
            ))}
          </div>
        ))}
      <div ref={chartControlsRef} className="chart-ctrls" data-options-open={optionsOpen} onKeyDown={(event) => {
        if (event.key !== 'Escape' || !optionsOpen) return
        event.preventDefault()
        event.stopPropagation()
        setOptionsOpen(false)
        optionsButtonRef.current?.focus()
      }}>
        <button type="button" className="ctrl-btn mobile-chart-tool" aria-controls={legendId} aria-expanded={legendExpanded ?? false}
          onClick={() => setLegendExpanded((shown) => !(shown ?? false))}>차트 값</button>
        <button type="button" ref={optionsButtonRef} className="ctrl-btn chart-options-trigger"
          aria-label="차트 옵션 더보기" aria-expanded={optionsOpen} aria-controls={optionsId}
          onClick={() => setOptionsOpen((shown) => !shown)}>더보기</button>
        <div id={optionsId} className="chart-options" role="group" aria-label="차트 옵션">
          {mobileOptions}
          <div className="chart-seasonal-options">
            {newspaper && (
              <button type="button" className={`ctrl-btn ${showChristmasBackground ? 'on' : ''}`} aria-pressed={showChristmasBackground}
                onClick={() => onChristmasBackgroundChange(!showChristmasBackground)}>크리스마스 배경</button>
            )}
            <div className="chart-snow-options" role="group" aria-label="눈 내림 범위">
              <span>눈 내림</span>
              {SNOWFALL_OPTIONS.map(({ id, label }) => (
                <button key={id} type="button" className={`ctrl-btn${snowfall === id ? ' on' : ''}`}
                  aria-pressed={snowfall === id} onClick={() => onSnowfallChange(id)}>{label}</button>
              ))}
            </div>
          </div>
          {active && <>
            {isBitcoin && <button type="button" className={`ctrl-btn ${showHalvings ? 'on' : ''}`} aria-pressed={showHalvings}
              onClick={onToggleHalvings}>반감기</button>}
            {isBitcoin && showHalvings && showHalvingWindow && (
              <button type="button" className="ctrl-btn" disabled={status !== 'ready'}
                aria-label={`다음 반감기 ${NEXT_HALVING_LABEL} 구간 보기`} onClick={jumpToHalvingWindow}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
                  <path d="M2 8h10m-4-4 4 4-4 4m6-9v10" />
                </svg>
              </button>
            )}
            <button type="button" className={`ctrl-btn ${showVolumeSpikes ? 'on' : ''}`} aria-pressed={showVolumeSpikes}
              data-tooltip="직전 20봉 평균의 2배 이상인 거래량에 별표 표시"
              onClick={onToggleVolumeSpikes}>거래량 별표</button>
            <button type="button" className="ctrl-btn zone-toggle buy" aria-pressed={showBuyZones}
              onClick={() => onToggleZones('support')}>매수 후보</button>
            <button type="button" className="ctrl-btn zone-toggle sell" aria-pressed={showSellZones}
              onClick={() => onToggleZones('resistance')}>매도 후보</button>
            {indicators.includes('rsi') && <button type="button" className="ctrl-btn"
              aria-pressed={rsiShading} onClick={onToggleRsiShading}>RSI 음영</button>}
            {indicators.includes('rsi') && (
              <button type="button" className={`ctrl-btn ${rsiDivergence ? 'on' : ''}`}
                aria-pressed={rsiDivergence} onClick={onToggleRsiDivergence}
                data-tooltip="원은 RSI 피벗, 마름모는 3봉 마감 뒤 확정. 첫 저점 RSI 40 이하·첫 고점 RSI 60 이상">RSI 다이버전스</button>
            )}
          </>}
          {active && <button type="button" className="ctrl-btn mascot-toggle" aria-pressed={showMascot}
            data-tooltip="차트 위 치이카와 표시" onClick={onToggleMascot}>치이카와</button>}
          {active && <button type="button" className="ctrl-btn" disabled={status !== 'ready' || capturing}
            data-tooltip="현재 차트를 PNG로 저장" onClick={async () => {
              const chart = chartRef.current
              if (!chart) return
              setCapturing(true)
              setCaptureFailed(false)
              try {
                const capture = await captureChart(chart, market, interval)
                if (matchMedia('(max-width: 900px), (pointer: coarse)').matches) {
                  setCapturePreview({ url: URL.createObjectURL(capture.png), filename: capture.filename })
                } else downloadChart(capture)
              } catch {
                setCaptureFailed(true)
              } finally {
                setCapturing(false)
              }
            }}>{capturing ? '저장 중…' : '캡처'}</button>}
          {captureFailed && <span role="status" className="ctrl-btn">캡처를 저장하지 못했습니다.</span>}
          {active && <button type="button" className="ctrl-btn" disabled={status !== 'ready'} onClick={() => {
            const bars = candlesRef.current
            if (bars.length < 2) return
            setValidation(bars.slice())
          }}>신호 검증</button>}
          {(['log', 'percent'] as const).map((m) => (
            <button
              key={m}
              className={`ctrl-btn ${scaleMode === m ? 'on' : ''}`}
              data-tooltip={m === 'log' ? '로그 스케일' : '퍼센트 스케일 (화면 첫 봉 기준)'}
              aria-pressed={scaleMode === m}
              onClick={() => setScaleMode((cur) => (cur === m ? 'normal' : m))}
            >
              {m === 'log' ? 'log' : '%'}
            </button>
          ))}
        </div>
      </div>
      {capturePreview && <AnalysisDialog title="차트 캡처" className="capture-dialog" closeText="×"
        onClose={() => setCapturePreview(null)}>
        <img className="capture-preview" src={capturePreview.url} alt="캡처한 차트" />
        <div className="capture-actions">
          <button type="button" className="tb-btn" onClick={() => setCapturePreview(null)}>취소</button>
          <a className="tb-btn on" href={capturePreview.url} download={capturePreview.filename}>PNG 저장</a>
        </div>
      </AnalysisDialog>}
      {status === 'loading' && <div className="chart-overlay">불러오는 중…</div>}
      {status === 'error' && <div className="chart-overlay">시세를 불러오지 못했습니다</div>}
      {validation && <SwingValidation bars={validation} market={market} interval={interval} onClose={() => setValidation(null)} />}
      {status === 'ready' && zoneSelection && zoneData && (
        <PriceZoneDetails key={`${market}:${interval}:${zoneSelection.key}`} market={market} initial={zoneSelection}
          zones={zoneData.visible.filter(zone => zone.side === 'support' ? showBuyZones : showSellZones)}
          all={zoneData.all} higher={zoneData.higher} higherLabel={higherLabel}
          onClose={() => setZoneSelection(undefined)} />
      )}
      <div ref={containerRef} className="chart" onContextMenu={(event) => {
        const touch = (event.nativeEvent as PointerEvent).pointerType === 'touch' ||
          performance.now() - lastChartTouch.current < 750
        if (touch || openPriceMenu(event.clientX, event.clientY)) event.preventDefault()
      }}>
        {snowfall === 'chart' && <Snowfall scope="chart" />}
        {awayFromLatest && (
          <button type="button" className="chart-latest" aria-label="최신 봉으로 이동"
            onClick={() => chartRef.current?.timeScale().scrollToRealTime()}>
            최신 봉으로
            <span className="chart-latest-icon" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 8h8m-3-3 3 3-3 3m6-8v10" />
              </svg>
            </span>
          </button>
        )}
        {active && showMascot && status === 'ready' && <ChartMascot key={`${market}:${interval}:${kind}`} chartRef={chartRef} seriesRef={candleRef}
          candlesRef={candlesRef} interactive={tool === 'cursor'} christmas={christmas} />}
      </div>
      {menuOpen && priceMenu && createPortal(
        <div ref={priceMenuRef} className="chart-price-menu" role="group" aria-label="가격 작업"
          style={{ left: priceMenu.x, top: priceMenu.y }}>
          <b>{formatPrice(priceMenu.point.price, market)}</b>
          <button type="button" autoFocus onClick={() => {
            const prim = primRef.current
            if (prim && canAddDrawing()) {
              if (!showDrawings) onShowDrawings(true)
              pushHistory()
              const drawing: Drawing = { id: crypto.randomUUID(), type: 'hline', points: [priceMenu.point] }
              prim.drawings = [...prim.drawings, drawing]
              chooseTool('cursor')
              select(drawing.id)
              persist()
            }
            setPriceMenu(null)
          }}>수평선 추가</button>
          <button type="button" disabled={!canAlertAt} onClick={() => {
            onAlertAt(priceMenu.point.price)
            setPriceMenu(null)
          }}>{canAlertAt ? '가격 알림 추가' : '현재가 수신 대기 중'}</button>
          {selectedId && <button type="button" onClick={() => {
            copyDrawing()
            setPriceMenu(null)
          }}>선택한 드로잉 복사</button>}
          {drawingClipboard.get(preferences)?.market === market && <button type="button" onClick={() => {
            pasteDrawing(priceMenu.point)
            setPriceMenu(null)
          }}>여기에 드로잉 붙여넣기</button>}
        </div>, document.body)}
      </div>
    </div>
  )
}
