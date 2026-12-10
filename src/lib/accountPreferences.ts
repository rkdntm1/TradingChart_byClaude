export const favoriteKey = 'chartview:favorites'
export const drawingPrefix = 'chartview:drawings:'
export const GUEST_DRAWING_LIMIT = 3
const legacyGuestPrefix = 'chartview:guest:'
const guestDrawings = new Map<string, string>()

const accountKeys = [
  favoriteKey, 'chartview:indicators', 'chartview:indicator-params', 'chartview:swings',
  'chartview:show-drawings', 'chartview:preview-buy-zones', 'chartview:preview-sell-zones', 'chartview:rsi-shading',
]

export interface Preferences {
  read: (key: string) => string | null
  write: (key: string, value: string) => void
  canGrowDrawings?: (count: number) => boolean
}

export const browserPreferences: Preferences = {
  read(key) {
    try { return localStorage.getItem(key) } catch { return null }
  },
  write(key, value) {
    try { localStorage.setItem(key, value) } catch { /* storage unavailable */ }
  },
}

export const guestPreferences: Preferences = {
  read(key) {
    if (key.startsWith(drawingPrefix)) return guestDrawings.get(key) ?? null
    return key === favoriteKey ? null : browserPreferences.read(key)
  },
  write(key, value) {
    if (key.startsWith(drawingPrefix)) guestDrawings.set(key, value)
    else if (key !== favoriteKey) browserPreferences.write(key, value)
  },
}

export function drawingArray(value: string | null): unknown[] {
  try {
    const data: unknown = JSON.parse(value ?? '[]')
    return Array.isArray(data) ? data : []
  } catch { return [] }
}

/** Only import into unused account keys, and keep guest edits plus older drawings above the guest limit. */
export function importGuestPreferences(account: Preferences) {
  let skippedDrawings = false
  const copy = (key: string, value: string | null) => {
    if (value === null || account.read(key) !== null) return
    if (key.startsWith(drawingPrefix) && account.canGrowDrawings?.(drawingArray(value).length) === false) {
      skippedDrawings = true
      return
    }
    account.write(key, value)
  }
  accountKeys.forEach((key) => copy(key, browserPreferences.read(key)))
  const drawingKeys = new Set<string>()
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const stored = localStorage.key(i)
      const key = stored?.startsWith(legacyGuestPrefix) ? stored.slice(legacyGuestPrefix.length) : stored
      if (key?.startsWith(drawingPrefix)) drawingKeys.add(key)
    }
  } catch { return skippedDrawings }
  for (const key of drawingKeys) {
    const legacy = browserPreferences.read(key)
    const edited = browserPreferences.read(legacyGuestPrefix + key)
    copy(key, edited === null ? legacy : JSON.stringify([
      ...drawingArray(edited), ...drawingArray(legacy).slice(GUEST_DRAWING_LIMIT),
    ]))
  }
  return skippedDrawings
}
