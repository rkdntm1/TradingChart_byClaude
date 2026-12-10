import type { SupabaseClient } from '@supabase/supabase-js'
import { browserPreferences, drawingArray, drawingPrefix, type Preferences } from './accountPreferences'

export const ACCOUNT_DRAWING_LIMIT = 20

export interface BirthDetails {
  birth_name: string | null
  gender: 'female' | 'male'
  birth_date: string
  birth_time: string | null
}

export type AccountProfile = { account_name: string; role: 'member' | 'admin' } & (BirthDetails | {
  birth_name: null; gender: null; birth_date: null; birth_time: null
})

const TABLE = 'chartview_preferences'
type Row = { setting_key: string; value: string }
export type SyncStatus = 'saved' | 'saving' | 'error' | 'drawing-limit'

export async function loadAccountProfile(client: SupabaseClient, userId: string) {
  const { data, error } = await client.from('chartview_profiles')
    .select('account_name,role,gender,birth_date,birth_time,birth_name').eq('user_id', userId).single()
  if (error) throw error
  return data as AccountProfile
}

const drawingCount = (key: string, value: string | null) =>
  key.startsWith(drawingPrefix) ? drawingArray(value).length : 0

export async function loadCloudPreferences(client: SupabaseClient, userId: string) {
  const values = new Map<string, string>()
  const pageSize = 200
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from(TABLE).select('setting_key,value')
      .eq('user_id', userId).order('setting_key').range(offset, offset + pageSize - 1)
    if (error) throw error
    for (const row of data as Row[]) values.set(row.setting_key, row.value)
    if (data.length < pageSize) return values
  }
}

export function createCloudPreferences(
  client: SupabaseClient, userId: string, values: Map<string, string>, role: AccountProfile['role'], onStatus: (status: SyncStatus) => void,
): Preferences & { flush: () => Promise<void>; stop: () => void } {
  const outbox = `chartview:outbox:${userId}:`
  const saved = new Map(values)
  const pending = new Map<string, string>()
  let timer: ReturnType<typeof setTimeout>
  let stopped = false
  let inFlight: Promise<void> | undefined
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const stored = localStorage.key(i)
      if (!stored?.startsWith(outbox)) continue
      const value = localStorage.getItem(stored)
      if (value === null) continue
      const key = stored.slice(outbox.length)
      pending.set(key, value)
      values.set(key, value)
    }
  } catch { /* storage unavailable */ }

  function schedule(delay: number) {
    clearTimeout(timer)
    if (!stopped) timer = setTimeout(() => { void flush() }, delay)
  }

  function flush(): Promise<void> {
    if (inFlight) return inFlight
    if (stopped || !pending.size) return Promise.resolve()
    clearTimeout(timer)
    const growth = ([key, value]: [string, string]) =>
      drawingCount(key, value) - drawingCount(key, saved.get(key) ?? null)
    const batch = [...pending].sort((a, b) => growth(a) - growth(b))
    onStatus('saving')
    inFlight = (async () => {
      try {
        const upsert = (entries: [string, string][]) => client.from(TABLE).upsert(
          entries.map(([setting_key, value]) => ({ user_id: userId, setting_key, value })),
        )
        const { error } = await upsert(batch)
        const limited = error?.message === 'chartview_drawing_limit'
        if (error && !limited) throw error
        // Retain rejected drawing growth in the outbox and sync the other edits.
        const accepted = limited ? batch.filter(entry => growth(entry) <= 0) : batch
        if (limited && accepted.length) {
          const result = await upsert(accepted)
          if (result.error) throw result.error
        }
        for (const [key, value] of accepted) {
          saved.set(key, value)
          if (pending.get(key) !== value) continue
          pending.delete(key)
          try {
            if (localStorage.getItem(outbox + key) === value) localStorage.removeItem(outbox + key)
          } catch { /* storage unavailable */ }
        }
        if (!stopped) {
          onStatus(limited ? 'drawing-limit' : pending.size ? 'saving' : 'saved')
          if (pending.size) schedule(limited ? 15_000 : 0)
        }
      } catch {
        if (!stopped) {
          onStatus('error')
          schedule(15_000)
        }
      } finally {
        inFlight = undefined
      }
    })()
    return inFlight
  }

  if (pending.size) schedule(0)
  return {
    canGrowDrawings: (count) => role === 'admin' ||
      count <= 0 || count + [...values].reduce((total, [key, value]) => total + drawingCount(key, value), 0) <= ACCOUNT_DRAWING_LIMIT,
    read: (key) => values.get(key) ?? null,
    write(key, value) {
      if (stopped || values.get(key) === value) return
      values.set(key, value)
      pending.set(key, value)
      browserPreferences.write(outbox + key, value)
      onStatus('saving')
      schedule(400)
    },
    flush,
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
