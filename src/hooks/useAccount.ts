import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { createCloudPreferences, loadCloudPreferences, type SyncStatus } from '../lib/cloudPreferences'
import { supabase } from '../lib/supabase'

export function useAccount() {
  const [user, setUser] = useState<User | null | undefined>(supabase ? undefined : null)
  const [connection, setConnection] = useState<{
    userId: string
    store?: ReturnType<typeof createCloudPreferences>
  }>()
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saved')
  const [attempt, setAttempt] = useState(0)
  const userId = user?.id

  useEffect(() => {
    const subscription = supabase?.auth.onAuthStateChange((_event, session) => {
      setUser((current) => {
        const next = session?.user ?? null
        return current !== undefined && current?.id === next?.id ? current : next
      })
    }).data.subscription
    return () => subscription?.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !userId) return
    const client = supabase
    let active = true
    let store: ReturnType<typeof createCloudPreferences> | undefined
    const flush = () => { void store?.flush() }
    loadCloudPreferences(client, userId).then((values) => {
      if (!active) return
      setSyncStatus('saved')
      store = createCloudPreferences(client, userId, values, setSyncStatus)
      setConnection({ userId, store })
      window.addEventListener('online', flush)
      document.addEventListener('visibilitychange', flush)
    }).catch(() => {
      if (active) setConnection({ userId })
    })
    return () => {
      active = false
      window.removeEventListener('online', flush)
      document.removeEventListener('visibilitychange', flush)
      store?.stop()
    }
  }, [userId, attempt])

  const loaded = Boolean(userId && connection?.userId === userId)
  return {
    user, store: loaded ? connection?.store : undefined,
    loadFailed: loaded && !connection?.store,
    syncStatus,
    retry() {
      setConnection(undefined)
      setAttempt(value => value + 1)
    },
  }
}
