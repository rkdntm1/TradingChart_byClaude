import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const loginSuffix = '@login.chartview.invalid'
export const LOGIN_ID_PATTERN = '[a-zA-Z0-9_]{3,24}'
const loginIdPattern = new RegExp(`^${LOGIN_ID_PATTERN}$`)

export function loginAddress(id: string) {
  const value = id.trim()
  return loginIdPattern.test(value) ? value.toLowerCase() + loginSuffix : undefined
}

export function accountIdentifier(email?: string) {
  return email?.endsWith(loginSuffix) ? email.slice(0, -loginSuffix.length) : email
}

export const supabase = (() => {
  if (!url || !key?.startsWith('sb_publishable_')) return null
  try {
    return createClient(url, key, { auth: { flowType: 'pkce' } })
  } catch {
    return null
  }
})()

export async function signUpWithId(email: string, password: string, browserId: string) {
  if (!supabase || !url || !key) throw new Error('Signup unavailable')
  const registration = createClient(url, key, { auth: {
    flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
    storageKey: 'chartview:registration',
  } })
  const { data, error } = await registration.auth.signUp({ email, password,
    options: { data: { chartview_signup_browser: browserId } },
  })
  if (error) throw error
  if (!data.session) throw new Error('ID signup is not configured')
  const { error: sessionError } = await supabase.auth.setSession({
    access_token: data.session.access_token, refresh_token: data.session.refresh_token,
  })
  if (sessionError) throw sessionError
}
