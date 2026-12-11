import { useEffect, useRef, useState, type FormEvent } from 'react'
import { isTalkHandle, loadTalkProfile, normalizeTalkHandle, saveTalkProfile, TALK_PHOTO_TYPES,
  validateTalkPhoto, type TalkProfile } from '../lib/talk'
import AnalysisDialog from './AnalysisDialog'
import TalkAvatar from './TalkAvatar'

export default function TalkProfileDialog({ userId, onClose, onSave }: {
  userId: string
  onClose: () => void
  onSave: (profile: TalkProfile) => void
}) {
  const [profile, setProfile] = useState<TalkProfile>()
  const [handle, setHandle] = useState('')
  const [photo, setPhoto] = useState<File | null>()
  const [preview, setPreview] = useState<{ file: File; url: string }>()
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [draggingPhoto, setDraggingPhoto] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    void loadTalkProfile(userId).then(current => {
      if (!active) return
      setProfile(current)
      setHandle(current?.handle ?? '')
    }).catch(() => {
      if (active) setLoadFailed(true)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [userId, attempt])

  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setPreview({ file: photo, url })
    return () => URL.revokeObjectURL(url)
  }, [photo])

  const selectPhoto = (file?: File) => {
    if (!file || saving) return
    const issue = validateTalkPhoto(file, true)
    setError(issue ?? '')
    if (!issue) setPhoto(file)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || loading || loadFailed) return
    const normalized = normalizeTalkHandle(handle)
    if (!isTalkHandle(normalized)) {
      setError('프로필 ID는 한글, 영문, 숫자, 밑줄로 3~20자를 입력해 주세요.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const updated = await saveTalkProfile(userId, normalized, photo)
      onSave(updated)
    } catch (failure) {
      const taken = typeof failure === 'object' && failure !== null && 'code' in failure && failure.code === '23505'
      setError(taken ? '이미 사용 중인 ID입니다.' : '프로필을 저장하지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setSaving(false)
    }
  }

  return <AnalysisDialog className="talk-profile-dialog" title="Talk 프로필 수정" closeText="×" onClose={() => { if (!saving) onClose() }}>
    {loading ? <p role="status">프로필을 불러오는 중…</p> : loadFailed ? <>
      <p role="alert">프로필을 불러오지 못했습니다.</p>
      <button type="button" className="tb-btn on" onClick={() => {
        setLoading(true)
        setLoadFailed(false)
        setAttempt(value => value + 1)
      }}>다시 시도</button>
    </> : <form className="talk-profile-form" onSubmit={submit}>
      <div className={`talk-profile-photo${draggingPhoto ? ' is-dragging' : ''}`}
        onDragOver={event => {
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          event.dataTransfer.dropEffect = saving ? 'none' : 'copy'
          setDraggingPhoto(!saving)
        }}
        onDragLeave={event => {
          const next = event.relatedTarget
          if (!(next instanceof Node) || !event.currentTarget.contains(next)) setDraggingPhoto(false)
        }}
        onDrop={event => {
          event.preventDefault()
          setDraggingPhoto(false)
          selectPhoto(event.dataTransfer.files[0])
        }}>
        <button type="button" className="talk-avatar-open" aria-label="프로필 아이콘에서 사진 선택"
          disabled={saving} onClick={() => fileInput.current?.click()}>
          <TalkAvatar path={photo === null ? null : profile?.avatar_path} preview={preview?.file === photo ? preview?.url : undefined} fallback="나" />
        </button>
        <input ref={fileInput} type="file" hidden accept={TALK_PHOTO_TYPES} disabled={saving} onChange={event => {
          selectPhoto(event.currentTarget.files?.[0])
          event.currentTarget.value = ''
        }} />
        <button type="button" className="tb-btn" disabled={saving} onClick={() => fileInput.current?.click()}>사진 선택</button>
        {(photo || (photo !== null && profile?.avatar_path)) && <button type="button" className="tb-btn" disabled={saving}
          onClick={() => { setPhoto(null); if (fileInput.current) fileInput.current.value = '' }}>사진 삭제</button>}
        <small className="talk-profile-drop-hint">사진 파일을 이곳에 끌어다 놓을 수 있어요.</small>
      </div>
      <label>프로필 ID
        <span className="talk-handle-input">
          <span aria-hidden="true">@</span>
          <input required autoCapitalize="none" spellCheck={false}
            value={handle} disabled={saving} onChange={event => setHandle(event.target.value)} />
        </span>
      </label>
      <small>한글, 영문, 숫자, 밑줄로 3~20자. Talk에 표시되는 ID입니다.</small>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="tb-btn on" disabled={saving}>{saving ? '저장 중…' : '프로필 저장'}</button>
    </form>}
  </AnalysisDialog>
}
