import { useState } from 'react'
import { formatPrice } from '../lib/market'
import { overlappingZone, zoneDistances, zoneKey, ZONE_STATUS, type Zone } from '../lib/priceZones'
import AnalysisDialog from './AnalysisDialog'

export default function PriceZoneDetails({ market, initial, zones, all, higher, higherLabel, onClose }: {
  market: string
  initial: { key: string; price?: number }
  zones: Zone[]
  all: Zone[]
  higher: Zone[]
  higherLabel: string
  onClose: () => void
}) {
  const [key, setKey] = useState(initial.key)
  const [entry, setEntry] = useState(initial.price === undefined ? undefined : String(Number(initial.price.toPrecision(10))))
  const selected = all.find(z => zoneKey(z) === key)
  const options = selected && !zones.some(z => zoneKey(z) === key) ? [...zones, selected] : zones
  const price = (value: number) => formatPrice(value, market)
  const caption = (z: Zone) => `${z.side === 'support' ? '매수 후보' : '매도 후보'} · ${price(z.low)}–${price(z.high)}`
  const nearbyEdge = selected && (selected.side === 'support' ? selected.high : selected.low)
  const entryPrice = nearbyEdge === undefined ? '' : entry ?? String(Number(nearbyEdge.toPrecision(12)))
  const value = Number(entryPrice)
  const levels = selected && value > 0 && Number.isFinite(value) ? zoneDistances(selected, value, all) : undefined
  return (
    <AnalysisDialog title="지지·저항 영역" onClose={onClose}>
      {options.length > 0 && <label className="zone-detail-input">영역
        <select value={selected ? key : ''} onChange={event => {
          setKey(event.target.value)
          setEntry(undefined)
        }}>
          {!selected && <option value="" disabled>영역 선택</option>}
          {options.map(zone => <option key={zoneKey(zone)} value={zoneKey(zone)}>{caption(zone)}</option>)}
        </select>
      </label>}
      {selected ? <>
        <p>{ZONE_STATUS[selected.status]} · 반응 {selected.touches}회 · 복귀 {selected.sweeps}회
          {overlappingZone(selected, higher) && ` · ${higherLabel} ${selected.side === 'support' ? '지지' : '저항'} 겹침`}</p>
        <label className="zone-detail-input">기준 진입가
          <input type="number" inputMode="decimal" min="0" step="any" value={entryPrice}
            onChange={event => setEntry(event.target.value)} />
        </label>
        <dl className="zone-detail-metrics">
          <dt>무효화 가격</dt><dd>{price(selected.invalidation)}</dd>
          <dt>무효화까지 거리</dt><dd>{levels?.risk === undefined ? '—' : price(levels.risk)}</dd>
          <dt>다음 {selected.side === 'support' ? '저항' : '지지'} 영역 경계</dt>
          <dd>{levels?.opposing === undefined ? '—' : price(levels.opposing)}</dd>
          <dt>반대 영역까지 거리</dt><dd>{levels?.room === undefined ? '—' : price(levels.room)}</dd>
          <dt>위험 대비 거리</dt><dd>{levels?.ratio === undefined ? '—' : `${levels.ratio.toFixed(2)}배`}</dd>
        </dl>
        <p>무효화 가격은 영역 경계에서 1 ATR 떨어진 값입니다. 종가가 복귀 기한을 넘겨도 영역은 무효화됩니다.</p>
        {levels?.risk === undefined && value > 0 && <p>기준 진입가는 무효화 가격의 영역 쪽에 있어야 합니다.</p>}
        {levels && levels.opposing === undefined && <p>기준 진입가 너머에 확인된 반대 영역이 없습니다.</p>}
      </> : <p>선택한 영역이 만료됐습니다. 남아 있는 영역을 확인할 수 있습니다.</p>}
    </AnalysisDialog>
  )
}
