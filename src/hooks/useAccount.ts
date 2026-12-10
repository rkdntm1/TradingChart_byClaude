import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { createCloudPreferences, loadAccountProfile, loadCloudPreferences, type AccountProfile, type BirthDetails, type SyncStatus } from '../lib/cloudPreferences'
import { supabase } from '../lib/supabase'

export function useAccount() {
  const [user, setUser] = useState<User | null | undefined>(supabase ? undefined : null)
  const [connection, setConnection] = useState<{
    userId: string
    profile?: AccountProfile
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
    Promise.all([loadCloudPreferences(client, userId), loadAccountProfile(client, userId)]).then(([values, profile]) => {
      if (!active) return
      setSyncStatus('saved')
      store = createCloudPreferences(client, userId, values, profile.role, setSyncStatus)
      setConnection({ userId, store, profile })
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
    profile: loaded ? connection?.profile : undefined,
    async saveBirthDetails(details: BirthDetails) {
      if (!supabase || !userId || !connection?.profile || !loaded) throw new Error('Profile unavailable')
      const { error } = await supabase.from('chartview_profiles').update(details).eq('user_id', userId).select('user_id').single()
      if (error) throw error
      setConnection(current => current?.userId === userId && current.profile
        ? { ...current, profile: { ...current.profile, ...details } } : current)
    },
    loadFailed: loaded && !connection?.store,
    syncStatus,
    retry() {
      setConnection(undefined)
      setAttempt(value => value + 1)
    },
  }
}
