import { KST_OFFSET } from './market/types'

const elements = [
  { name: '목(木)', color: '#73cfa1', lines: ['작은 씨앗이 자라는 날', '새순처럼 천천히', '기회의 싹을 살펴볼 때'], note: '오늘의 재미는 뜻밖의 발견에 있습니다. 평소 지나치던 작은 것에 눈길을 줘 보세요.' },
  { name: '화(火)', color: '#ff9879', lines: ['불꽃은 밝게, 마음은 차분하게', '들뜬 마음에 한 박자', '온기가 번지는 날'], note: '먼저 눈에 띄는 것은 반짝이기 마련입니다. 잠깐 쉬었다 돌아오면 다른 풍경이 보일지도 몰라요.' },
  { name: '토(土)', color: '#e8c586', lines: ['한 걸음씩 단단하게', '내 페이스를 지키는 날', '작은 정리가 부르는 여유'], note: '빈칸 하나를 정리하는 일이 의외의 성취감을 줍니다. 오늘은 소소한 만족이 행운입니다.' },
  { name: '금(金)', color: '#c7d2e5', lines: ['덜어낼수록 선명하게', '심플함이 어울리는 날', '반짝이는 기준 하나'], note: '이어지는 선택이 복잡하게 느껴진다면 가장 간단한 것부터 골라보세요. 마음이 가벼워질 거예요.' },
  { name: '수(水)', color: '#8bb8ff', lines: ['흐름을 읽는 느긋함', '잠깐 멈추는 것도 흐름', '유연함이 어울리는 날'], note: '서둘러 답을 내지 않아도 괜찮습니다. 산책 한 바퀴나 물 한 잔이 생각을 새롭게 해 줄지도 몰라요.' },
] as const

const charms = ['따뜻한 차', '파란 펜', '작은 메모지', '햇빛 드는 자리', '물 한 잔', '좋아하는 노래', '가벼운 산책'] as const

export function dailyFortune(now = Date.now()) {
  const day = Math.floor((now + KST_OFFSET * 1000) / 86_400_000)
  const date = new Date(day * 86_400_000).toISOString().slice(0, 10)
  const element = elements[day % elements.length]
  const line = element.lines[Math.floor(day / elements.length) % element.lines.length]
  return { date, element: element.name, color: element.color, line, note: element.note, charm: charms[day % charms.length] }
}
