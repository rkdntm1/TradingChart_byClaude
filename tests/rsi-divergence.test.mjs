import assert from 'node:assert/strict'
import test from 'node:test'
import { rsiDivergences } from '../src/lib/indicators.ts'

const expected = [{ from: 15, to: 29, confirmedAt: 32, direction: 'bullish' }]

function fixture() {
  const bars = Array.from({ length: 34 }, () => ({ high: 105, low: 95, close: 100 }))
  const momentum = Array(34).fill(50)
  momentum[15] = 38
  momentum[29] = 45
  bars[15].low = 80
  bars[28].low = 70
  bars[29].low = 90
  return { bars, momentum }
}

test('detects one bullish divergence using a price low beside the RSI pivot', () => {
  const { bars, momentum } = fixture()
  assert.deepEqual(rsiDivergences(bars, momentum, 33), expected)
})

test('ignores a wick crossing but rejects a close beyond the ATR tolerance', () => {
  const { bars, momentum } = fixture()
  bars[22].low = 74
  assert.deepEqual(rsiDivergences(bars, momentum, 33), expected)
  bars[22].close = 74
  assert.deepEqual(rsiDivergences(bars, momentum, 33), expected)
  bars[22].low = bars[22].close = 65
  assert.deepEqual(rsiDivergences(bars, momentum, 33), [])
})

test('checks the price line at the actual candle positions of the paired extremes', () => {
  const { bars, momentum } = fixture()
  bars[15].low = 90
  bars[17].low = 80
  bars[19].low = bars[19].close = 76
  assert.deepEqual(rsiDivergences(bars, momentum, 33), expected)
  bars[19].low = bars[19].close = 75
  assert.deepEqual(rsiDivergences(bars, momentum, 33), [])
})

test('waits for the third closed bar and ignores the forming candle', () => {
  const { bars, momentum } = fixture()
  assert.deepEqual(rsiDivergences(bars, momentum, 32), [])
  bars[32].low = 1
  momentum[32] = 1
  assert.deepEqual(rsiDivergences(bars, momentum, 32), [])
  bars[32].low = 95
  momentum[32] = 50
  bars[33].low = 1
  momentum[33] = 1
  assert.deepEqual(rsiDivergences(bars, momentum, 33), expected)
})

test('mirrors the rule for bearish signals and rejects an RSI line crossing', () => {
  const { bars, momentum } = fixture()
  const mirrored = bars.map(bar => ({ high: 200 - bar.low, low: 200 - bar.high, close: 200 - bar.close }))
  const inverted = momentum.map(value => 100 - value)
  assert.deepEqual(rsiDivergences(mirrored, inverted, 33), [{ ...expected[0], direction: 'bearish' }])
  momentum[22] = 41
  assert.deepEqual(rsiDivergences(bars, momentum, 33), [])
})
