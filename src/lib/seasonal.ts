import { KST_OFFSET } from './market/types'

// The holiday outfits run up to and including Christmas Day in Korea.
export function isChristmasSeason(timestamp: number) {
  const seoulDate = new Date(timestamp + KST_OFFSET * 1000)
  const day = seoulDate.getUTCDate()
  return seoulDate.getUTCMonth() === 11 && day >= 13 && day <= 25
}
