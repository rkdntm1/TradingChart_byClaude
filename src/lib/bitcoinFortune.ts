import { bucketStart, INTERVAL_SEC, KST_OFFSET } from './market/types'

export const BITCOIN_GENESIS = new Date('2009-01-03T18:15:05Z')
export const BITCOIN_PILLARS = ['무자 戊子', '갑자 甲子', '기유 己酉', '병인 丙寅']
const stems = '갑을병정무기경신임계'
const branches = '자축인묘진사오미신유술해'
const cycle = (n: number) => ((n % 60) + 60) % 60
const ganzhi = (n: number) => stems[n % 10] + branches[n % 12]
const birthDay = bucketStart(BITCOIN_GENESIS.getTime(), '1D', KST_OFFSET)
const kstDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long' })
export const genesisDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'medium', hourCycle: 'h23',
}).format(BITCOIN_GENESIS)

const daily = [
  '새 가지가 뻗는 날이에요. 기유의 흙이 새싹을 받치듯, 비트코인 이야기에서도 작은 실험 하나가 긴 여정의 출발점이 되는 장면이 어울려요.',
  '덩굴이 다른 가지를 만나는 날이에요. 비트코인의 오래된 규칙을 완전히 바꾸지 않아도, 사람들이 그 규칙을 쓰는 방식은 더 유연해질 수 있겠어요.',
  '햇빛이 흙을 데우는 날이에요. 비트코인에 쏠린 관심보다 그 관심 덕에 무엇이 또렷해졌는지 살펴보면 오늘의 이야기가 더 선명해져요.',
  '작은 등불이 오래 가는 날이에요. 기유의 차분한 흙에 정화의 온기를 더하면, 화려한 소식보다 오래 읽히는 기록 하나가 어울려요.',
  '두 흙이 만나 밑바닥을 다지는 날이에요. 무자년의 단단함을 떠올리며, 비트코인이 반복해서 지켜 온 원칙을 되짚기에 어울리는 흐름이에요.',
  '태어난 날의 기토와 같은 흙을 만났어요. 새 일을 벌이는 이야기보다 이미 있는 기록과 도구를 정돈하는 이야기에 더 힘이 실려요.',
  '거친 쇠에 윤곽이 잡히는 날이에요. 비트코인에 대한 막연한 인상을 구체적인 규칙이나 질문으로 바꿔 보면 재미있는 답을 만날 수 있겠어요.',
  '빛에 비춰야 드러나는 결이 있어요. 기유의 유금과 신금이 겹치는 오늘은, 큰 이야기 속에서 잘 알려지지 않은 세부가 돋보이는 날로 읽어요.',
  '큰물이 흙의 경계를 시험해요. 비트코인에 붙은 여러 해석이 한꺼번에 흐를 때, 어디까지가 기록이고 어디부터가 이야기인지 선명하게 그려 보세요.',
  '잔잔한 물이 겨울 흙에 스며드는 날이에요. 자월의 물기와 닮은 오늘은, 잊고 있던 질문이나 오래된 기록을 다시 꺼내 보기에 잘 어울려요.',
]

const years: Record<number, string> = {
  2026: '병오의 큰 불이 기유의 흙을 덥히는 해예요. 태어날 때의 자(子)와 올해의 오(午)가 마주 보니, 비트코인을 두고 오래된 관점과 새로운 해석이 부딪히는 모습이 어울려요. 관심의 크기보다 그 속에서 어떤 설명이 남는지가 올해의 주제예요.',
  2027: '정미는 등불처럼 은은하게 흙을 비추는 해예요. 기유의 흙이 미(未)의 흙을 만나니, 비트코인의 규칙을 더 많은 사람이 이해하고 쓸 수 있게 가다듬는 장면이 어울려요.',
  2028: '무신의 흙과 쇠는 뼈대와 도구를 뜻해요. 출생 시주의 인(寅)과 신(申)이 마주 보니, 기존 방식을 되짚고 쓰임새를 넓히는 이야기가 어울려요.',
  2029: '기유라는 글자가 비트코인의 태어난 날과 겹쳐요. 처음의 규칙을 다시 읽고, 오래 살아남은 이유를 묻는 시기로 풀어볼 수 있어요.',
  2030: '경술의 단단한 쇠와 흙은 윤곽을 또렷하게 만들어요. 여러 해 동안 쌓인 시도 중 무엇이 일상에 자리 잡는지 살펴보는 이야기예요.',
}
const yearThemes = ['새 쓰임새를 키우는 해', '관심이 모여 이야기가 커지는 해', '기유의 흙처럼 기반을 다지는 해', '도구와 규칙을 손보는 해', '사람들과 기록을 이어주는 해']
const yearMarketNotes: Record<number, string> = {
  2026: '관심이 실제 수요로 이어졌는지는 현물 거래량과 미국 현물 비트코인 ETF의 주간 순유입을 함께 보면 좋아요. 하루 급증보다 몇 주 동안 흐름이 이어지는지가 관찰 포인트예요.',
  2027: '접근성이 좋아지는지 보려면 수탁 서비스의 비용과 거래소의 매수·매도 호가 차이를 살펴보세요. 거래 편의가 개선돼도 가격 변동성은 따로 평가해야 해요.',
  2028: '발행 속도가 바뀌는 시기에는 신규 발행량과 채굴 수익에서 수수료가 차지하는 비중이 관찰 포인트예요. 공급 변화가 실제 가격에 어떻게 반영되는지는 수요와 함께 봐야 해요.',
  2029: '오랜 기간 남은 수요를 보려면 월간 현물 거래량과 고점 대비 최대 하락폭을 함께 살펴보세요. 거래량은 시장 참여를, 하락폭은 그 과정에서 겪은 가격 위험을 보여줘요.',
  2030: '실제 쓰임새는 온체인 거래 건수와 수수료 추이로 살펴볼 수 있어요. 거래소 내부 이동이나 여러 건을 묶은 거래도 섞이므로, 거래 건수와 실사용자 수는 구분해서 해석해야 해요.',
}

export function bitcoinFortune(now: number) {
  // 기유 is the 46th day of the 60-day cycle, indexed from zero.
  const day = cycle(45 + (bucketStart(now, '1D', KST_OFFSET) - birthDay) / INTERVAL_SEC['1D'])
  const year = new Date(now + KST_OFFSET * 1000).getUTCFullYear()
  const annual = (target: number) => {
    const index = cycle(target - 4)
    return {
      label: `${target}년 · ${ganzhi(index)}년`,
      text: years[target] ?? `기유 일주를 중심에 놓고 보면, ${yearThemes[Math.floor(index % 10 / 2)]}로 읽을 수 있어요. 비트코인이 어떤 기록과 규칙을 이어가는지에 초점을 맞춘 풀이예요.`,
      marketNote: yearMarketNotes[target] ?? '단기 뉴스와 장기 흐름을 구분하려면 월간 현물 거래량, 고점 대비 하락폭, 온체인 수수료를 같은 기간으로 놓고 비교해 보세요.',
    }
  }
  return {
    today: {
      label: `${kstDate.format(now)} · ${ganzhi(day)}일`,
      text: daily[day % 10],
      marketNote: '오늘 가격이 크게 움직였다면 현물 거래량이 평소보다 늘었는지부터 살펴보세요. 공포·탐욕 지수는 시장 심리, 김프는 국내외 가격 차이를 보여주므로 가격과 거래량에 맥락을 더하는 데 쓸 수 있어요.',
    },
    thisYear: annual(year),
    nextYear: annual(year + 1),
    future: [annual(year + 2), annual(year + 3), annual(year + 4)],
  }
}
