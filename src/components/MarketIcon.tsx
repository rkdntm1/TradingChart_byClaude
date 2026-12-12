export default function MarketIcon({ symbol, stock }: { symbol: string; stock: boolean }) {
  const directory = stock ? 'companies' : 'cryptos'
  const ticker = stock ? symbol : `${symbol}-USD`
  const src = `https://assetmarketcap.com/static/icons/${directory}/${encodeURIComponent(ticker)}.png`

  return <span className="market-icon" aria-hidden="true">
    {symbol.slice(0, 3)}
    <img key={src} src={src} alt="" loading="lazy" decoding="async" draggable={false} referrerPolicy="no-referrer"
      onError={(event) => { event.currentTarget.hidden = true }} />
  </span>
}
