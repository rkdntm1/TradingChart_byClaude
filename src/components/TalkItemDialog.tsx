import { useRef, useState, type FormEvent } from 'react'
import { COMMENT_LIMIT, deleteTalkComment, deleteTalkPost, editTalkComment, editTalkPost, POST_LIMIT,
  TALK_PHOTO_TYPES, talkLength, validateTalkPhoto, type TalkComment, type TalkPost } from '../lib/talk'
import AnalysisDialog from './AnalysisDialog'

export type TalkItemAction<T extends TalkPost | TalkComment> = { mode: 'edit' | 'delete'; item: T }

export default function TalkItemDialog({ action, userId, onClose, onSave, onDelete }: {
  action: TalkItemAction<TalkPost | TalkComment>
  userId: string
  onClose: () => void
  onSave: (changes: { body: string; image_path?: string | null }) => void
  onDelete: () => void
}) {
  const { item, mode } = action
  const post = 'image_path' in item ? item : undefined
  const label = post ? '게시글' : '댓글'
  const limit = post ? POST_LIMIT : COMMENT_LIMIT
  const [text, setText] = useState(item.body)
  const [photo, setPhoto] = useState<File | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const photoInput = useRef<HTMLInputElement>(null)
  const length = talkLength(text)
  const hasPhoto = Boolean(photo || (photo === undefined && post?.image_path))
  const close = () => { if (!busy) onClose() }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy || (mode === 'edit' && (length > limit || (!length && !hasPhoto)))) return
    setBusy(true)
    setError('')
    try {
      if (mode === 'delete') {
        if (post) await deleteTalkPost(item.id)
        else await deleteTalkComment(item.id)
        onDelete()
      } else {
        const changes = post ? await editTalkPost(post, userId, text, photo) :
          { body: await editTalkComment(item.id, text) }
        onSave(changes)
      }
    } catch {
      setError(mode === 'delete' ? '삭제하지 못했습니다. 다시 시도해 주세요.' : '수정 내용을 저장하지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return <AnalysisDialog title={label + (mode === 'delete' ? ' 삭제' : ' 수정')} onClose={close}
    className="notice-dialog talk-item-dialog" closeText="×">
    <form onSubmit={submit}>
      {mode === 'delete' ? <p className="notice-copy">
        {post ? '게시글과 달린 댓글을 삭제할까요?' : '이 댓글을 삭제할까요?'}
      </p> : <>
        <textarea aria-label={label + ' 수정 내용'} value={text} disabled={busy} rows={4}
          onChange={event => setText(event.target.value)} />
        <div className="talk-compose-actions">
          {post && <>
            <input ref={photoInput} type="file" hidden accept={TALK_PHOTO_TYPES} disabled={busy} onChange={event => {
              const file = event.target.files?.[0]
              if (!file) return
              const issue = validateTalkPhoto(file)
              setError(issue ?? '')
              if (issue) event.target.value = ''
              else setPhoto(file)
            }} />
            <button type="button" className="tb-btn" disabled={busy} onClick={() => photoInput.current?.click()}>
              {hasPhoto ? '사진 변경' : '사진 첨부'}
            </button>
            {hasPhoto && <button type="button" className="tb-btn" disabled={busy}
              onClick={() => { setPhoto(null); if (photoInput.current) photoInput.current.value = '' }}>사진 제거</button>}
            {photo && <span className="talk-attached-photo">{photo.name}</span>}
          </>}
          <small className={length > limit ? 'talk-over-limit' : undefined}>{length}/{limit}</small>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="talk-item-actions">
        <button type="button" className="tb-btn" disabled={busy} onClick={close}>취소</button>
        <button type="submit" className={mode === 'delete' ? 'tb-btn talk-delete-action' : 'tb-btn on'}
          disabled={busy || (mode === 'edit' && (length > limit || (!length && !hasPhoto)))}>
          {busy ? '처리 중…' : mode === 'delete' ? '삭제' : '저장'}
        </button>
      </div>
    </form>
  </AnalysisDialog>
}
