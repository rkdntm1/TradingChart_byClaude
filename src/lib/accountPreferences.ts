export const favoriteKey = 'chartview:favorites'
export const drawingPrefix = 'chartview:drawings:'
export const GUEST_DRAWING_LIMIT = 3
const guestPrefix = 'chartview:guest:'

const accountKeys = [
  favoriteKey, 'chartview:indicators', 'chartview:indicator-params', 'chartview:swings',
  'chartview:show-drawings', 'chartview:preview-buy-zones', 'chartview:preview-sell-zones', 'chartview:rsi-shading',
]

export interface Preferences {
  read: (key: string) => string | null
  write: (key: string, value: string) => void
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
  read: (key) => browserPreferences.read(guestPrefix + key) ?? browserPreferences.read(key),
  write: (key, value) => browserPreferences.write(key.startsWith(drawingPrefix) ? guestPrefix + key : key, value),
}

function drawingArray(value: string | null): unknown[] {
  try {
    const data: unknown = JSON.parse(value ?? '[]')
    return Array.isArray(data) ? data : []
  } catch { return [] }
}

/** Only import into unused account keys, and keep guest edits plus older drawings above the guest limit. */
export function importGuestPreferences(account: Preferences) {
  const copy = (key: string, value: string | null) => {
    if (value !== null && account.read(key) === null) account.write(key, value)
  }
  accountKeys.forEach((key) => copy(key, guestPreferences.read(key)))
  const drawingKeys = new Set<string>()
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)?.replace(/^chartview:guest:/, '')
      if (key?.startsWith(drawingPrefix)) drawingKeys.add(key)
    }
  } catch { return }
  for (const key of drawingKeys) {
    const legacy = browserPreferences.read(key)
    const edited = browserPreferences.read(guestPrefix + key)
    copy(key, edited === null ? legacy : JSON.stringify([
      ...drawingArray(edited), ...drawingArray(legacy).slice(GUEST_DRAWING_LIMIT),
    ]))
  }
}
