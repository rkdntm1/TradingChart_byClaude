import { useEffect, useId, useRef, useState } from 'react'
import { useDialogBackdrop } from '../hooks/useDialogBackdrop'
import { supabase } from '../lib/supabase'
import type { TalkProfile } from '../lib/talk'
import TalkAvatar from './TalkAvatar'

export interface AccountGate {
  title: string
  description: string
}

export type AccountDialogMode = 'login' | 'account' | AccountGate

export default function AccountDialog({ mode, onClose, onLogin, userLabel, talkProfile, status, error, onImport, onRetry, onSignOut, onBirthDetails, hasBirthDetails, onEditProfile }: {
  mode: AccountDialogMode
  onClose: () => void
  onLogin: () => void
  userLabel?: string
  talkProfile?: TalkProfile
  status: string
  error?: string
  onImport?: () => boolean
  onBirthDetails?: () => void
  onEditProfile?: () => void
  hasBirthDetails?: boolean
  onRetry?: () => void
  onSignOut: () => Promise<string | undefined>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const backdrop = useDialogBackdrop(onClose)
  const [provider, setProvider] = useState<'google' | 'kakao' | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    const restore = (event: PageTransitionEvent) => { if (event.persisted) setProvider(null) }
    window.addEventListener('pageshow', restore)
    return () => {
      dialog?.close()
      window.removeEventListener('pageshow', restore)
    }
  }, [])

  const signIn = async (next: 'google' | 'kakao') => {
    if (!supabase || provider) return
    setProvider(next)
    setMessage('')
    try {
      const redirectTo = new URL(import.meta.env.BASE_URL, window.location.href).href
      const result = await supabase.auth.signInWithOAuth({ provider: next, options: { redirectTo } })
      if (result.error || !result.data.url) throw result.error ?? new Error('OAuth URL unavailable')
    } catch {
      setProvider(null)
      setMessage(next === 'kakao'
        ? '카카오 로그인을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        : 'Google 로그인을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    }
  }

  const signOut = async () => {
    setBusy(true)
    try {
      const failure = await onSignOut()
      if (failure) setMessage(failure)
    } catch {
      setMessage('로그아웃하지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={ref} className={`account-dialog${typeof mode === 'object' ? ' notice-dialog' : ''}`} aria-labelledby={titleId} {...backdrop}
      onCancel={(event) => { event.preventDefault(); onClose() }}>
      <header className="ap-head">
        <b id={titleId}>{typeof mode === 'object' ? mode.title : mode === 'account' ? '내 계정' : 'ChartView 로그인'}</b>
        <button type="button" className="tb-btn" aria-label="닫기" onClick={onClose}>×</button>
      </header>
      {typeof mode === 'object' ? <>
        <p className="notice-copy">{mode.description}</p>
        <button type="button" className="tb-btn notice-action" onClick={onLogin}>로그인</button>
      </> : mode === 'login' ? <>
        {supabase ? <p>로그인하면 관심종목과 차트 설정을 기기 간에 저장할 수 있습니다.</p>
          : <p role="status">로그인 서비스 설정이 완료되면 Google과 카카오로 로그인할 수 있습니다.</p>}
        <div className="account-providers">
          <button type="button" className="account-provider google" disabled={!supabase || provider !== null}
            onClick={() => void signIn('google')}>{provider === 'google' ? 'Google 연결 중…' : 'Google로 계속하기'}</button>
          <button type="button" className="account-provider kakao" disabled={!supabase || provider !== null}
            onClick={() => void signIn('kakao')}>{provider === 'kakao' ? '카카오 연결 중…' : '카카오로 계속하기'}</button>
        </div>
      </> : <>
        <section className="account-profile" aria-label="프로필 정보">
          <h3>프로필 정보</h3>
          <div className="account-identity">
            <TalkAvatar path={talkProfile?.avatar_path} fallback={userLabel?.slice(0, 1).toUpperCase() || '나'} />
            <div>
              <strong>{userLabel}</strong>
              <dl><dt>프로필 ID</dt><dd>{talkProfile ? '@' + talkProfile.handle : '미등록'}</dd></dl>
              <p role="status">{status}</p>
            </div>
          </div>
        </section>
        {onBirthDetails && <button type="button" className="tb-btn on account-main-action" onClick={onBirthDetails}>
          {hasBirthDetails ? '사주 정보 수정하기' : '사주 정보 입력하기'}
        </button>}
        <div className="account-actions">
          {onEditProfile && <button type="button" className="tb-btn" onClick={onEditProfile}>프로필 수정</button>}
          {onRetry && <button type="button" className="tb-btn" onClick={onRetry}>동기화 다시 시도</button>}
          {onImport && <button type="button" className="tb-btn" onClick={() => {
            const skipped = onImport()
            setMessage(skipped ? '계정의 드로잉 한도로 일부 종목의 드로잉을 가져오지 못했습니다.' : '비어 있는 항목에 이 기기의 설정을 가져왔습니다.')
          }}>이 기기의 설정 가져오기</button>}
          <button type="button" className="tb-btn" disabled={busy} onClick={() => void signOut()}>로그아웃</button>
        </div>
      </>}
      {(message || error) && <p className="account-message" role="status">{message || error}</p>}
    </dialog>
  )
}
