import { useState } from 'react'
import { BITCOIN_GENESIS, BITCOIN_PILLARS, bitcoinFortune, genesisDate } from '../lib/bitcoinFortune'
import AnalysisDialog from './AnalysisDialog'

const genesisSource = 'https://help.blockstream.com/education/glossary/genesis-block'
const pillarNames = ['연주', '월주', '일주', '시주']

export default function BitcoinFortune() {
  const [reading, setReading] = useState<ReturnType<typeof bitcoinFortune> | null>(null)

  return (
    <>
      <button className="bitcoin-fortune-trigger" type="button" aria-label="비트코인 사주" title="비트코인 사주"
        aria-haspopup="dialog" onClick={() => setReading(bitcoinFortune(Date.now()))}>
        <span className="bitcoin-fortune-icon" aria-hidden="true">₿</span>
        <span><span className="bitcoin-fortune-name">비트코인 </span>사주</span>
      </button>
      {reading && (
        <AnalysisDialog title="비트코인 사주" onClose={() => setReading(null)} className="bitcoin-fortune-dialog" closeText="×">
          <p className="bitcoin-fortune-origin">
            <a href={genesisSource} target="_blank" rel="noreferrer">제네시스 블록</a>
            <span> · <time dateTime={BITCOIN_GENESIS.toISOString()}>{genesisDate}</time> KST</span>
          </p>
          <dl className="bitcoin-fortune-pillars">
            {BITCOIN_PILLARS.map((pillar, index) => (
              <div key={pillar}><dt>{pillarNames[index]}</dt><dd>{pillar}</dd></div>
            ))}
          </dl>
          <div className="bitcoin-fortune-readings">
            {([
              ['오늘의 사주', reading.today],
              ['금년 사주', reading.thisYear],
              ['내년 사주', reading.nextYear],
            ] as const).map(([heading, period]) => (
              <section key={heading}>
                <h3>{heading}</h3>
                <span className="bitcoin-fortune-period">{period.label}</span>
                <p>{period.text}</p>
                <p className="fortune-market-note"><strong>투자 관점</strong> {period.marketNote}</p>
              </section>
            ))}
            <section>
              <h3>앞으로의 사주</h3>
              <ol>
                {reading.future.map((period) => (
                  <li key={period.label}>
                    <span className="bitcoin-fortune-period">{period.label}</span>
                    <p>{period.text}</p>
                    <p className="fortune-market-note"><strong>투자 관점</strong> {period.marketNote}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
          <p className="bitcoin-fortune-note">사주 풀이는 재미용이며, 투자 해설은 시장 지표를 읽는 참고용입니다.</p>
        </AnalysisDialog>
      )}
    </>
  )
}
