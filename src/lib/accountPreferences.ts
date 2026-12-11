export const favoriteKey = 'chartview:favorites'
export const drawingPrefix = 'chartview:drawings:'
export const GUEST_DRAWING_LIMIT = 3
const guestDrawings = new Map<string, string>()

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
