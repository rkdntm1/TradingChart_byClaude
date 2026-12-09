import type { SupabaseClient } from '@supabase/supabase-js'
import { browserPreferences, type Preferences } from './accountPreferences'

const TABLE = 'chartview_preferences'
type Row = { setting_key: string; value: string }
export type SyncStatus = 'saved' | 'saving' | 'error'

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
  client: SupabaseClient, userId: string, values: Map<string, string>, onStatus: (status: SyncStatus) => void,
): Preferences & { flush: () => Promise<void>; stop: () => void } {
  const outbox = `chartview:outbox:${userId}:`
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
    const batch = new Map(pending)
    onStatus('saving')
    inFlight = (async () => {
      try {
        const { error } = await client.from(TABLE).upsert(
          Array.from(batch, ([setting_key, value]) => ({ user_id: userId, setting_key, value })),
        )
        if (error) throw error
        for (const [key, value] of batch) {
          if (pending.get(key) !== value) continue
          pending.delete(key)
          try {
            if (localStorage.getItem(outbox + key) === value) localStorage.removeItem(outbox + key)
          } catch { /* storage unavailable */ }
        }
        if (!stopped) {
          onStatus(pending.size ? 'saving' : 'saved')
          if (pending.size) schedule(0)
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
