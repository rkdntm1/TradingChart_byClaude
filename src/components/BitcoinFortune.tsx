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
              </section>
            ))}
            <section>
              <h3>앞으로의 사주</h3>
              <ol>
                {reading.future.map((period) => (
                  <li key={period.label}>
                    <span className="bitcoin-fortune-period">{period.label}</span>
                    <p>{period.text}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
          <p className="bitcoin-fortune-note">한국시간으로 환산한 출생 사주를 바탕으로 한 재미용 해석입니다.</p>
        </AnalysisDialog>
      )}
    </>
  )
}
