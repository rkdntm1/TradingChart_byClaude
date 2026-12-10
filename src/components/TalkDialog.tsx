import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { addTalkComment, addTalkPost, COMMENT_LIMIT, downloadTalkPhoto, formatTalkAge, loadTalkComments, loadTalkPosts,
  loadTalkProfile, POST_LIMIT, TALK_PAGE_SIZE, TALK_PHOTO_TYPES, talkLength, validateTalkPhoto, type TalkProfile } from '../lib/talk'
import AnalysisDialog from './AnalysisDialog'
import TalkAvatar from './TalkAvatar'

const talkTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Seoul',
})

function useTalkPage<T extends { id: number }>(fetchPage: (before?: number) => Promise<T[]>) {
  const [entries, setEntries] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [more, setMore] = useState(false)
  const request = useRef(0)

  const load = useCallback(async (before?: number) => {
    const current = ++request.current
    setLoading(true)
    setFailed(false)
    try {
      const page = await fetchPage(before)
      if (current !== request.current) return
      setEntries(items => before === undefined ? page : [...items, ...page])
      setMore(page.length === TALK_PAGE_SIZE)
    } catch {
      if (current === request.current) setFailed(true)
    } finally {
      if (current === request.current) setLoading(false)
    }
  }, [fetchPage])

  useEffect(() => {
    void load()
    return () => { request.current++ }
  }, [load])

  return { entries, setEntries, loading, failed, more, load }
}

function TalkByline({ author, date, me, now, profile }: { author: string; date: string; me: string; now: number; profile?: TalkProfile }) {
  return <div className="talk-byline">
    <TalkAvatar path={profile?.avatar_path} fallback={author === me ? '나' : author.slice(0, 2).toUpperCase()} />
    <strong>{profile ? '@' + profile.handle : author === me ? '나' : '회원 ' + author.slice(0, 8)}</strong>
    <time dateTime={date} title={talkTime.format(new Date(date))}>{formatTalkAge(date, now)}</time>
  </div>
}

function TalkPhoto({ path }: { path: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    let active = true
    let objectUrl = ''
    const load = async () => {
      try {
        const blob = await downloadTalkPhoto(path)
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      } catch {
        if (active) setFailed(true)
      }
    }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      void load()
    }, { rootMargin: '120px' })
    observer.observe(element)
    return () => {
      active = false
      observer.disconnect()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path])

  return <div ref={ref} className="talk-photo">
    {url ? <button type="button" className="talk-photo-open" aria-label="첨부 사진 전체화면 보기"
      aria-haspopup="dialog" onClick={() => setExpanded(true)}>
      <img src={url} alt="게시글 첨부 사진" />
    </button> : failed ? '사진을 불러오지 못했습니다.' : '사진을 불러오는 중…'}
    {expanded && <AnalysisDialog title="첨부 사진" className="talk-photo-viewer" closeText="×" onClose={() => setExpanded(false)}>
      <img src={url} alt="게시글 첨부 사진" />
    </AnalysisDialog>}
  </div>
}

function TalkComments({ postId, userId, now, ownProfile }: { postId: number; userId: string; now: number; ownProfile?: TalkProfile }) {
  const fetchPage = useCallback((before?: number) => loadTalkComments(postId, before), [postId])
  const { entries, setEntries, loading, failed, more, load } = useTalkPage(fetchPage)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const length = talkLength(body)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!length || length > COMMENT_LIMIT || sending || loading) return
    setSending(true)
    setError('')
    try {
      const comment = await addTalkComment(postId, body)
      setEntries(previous => [comment, ...previous])
      setBody('')
    } catch {
      setError('댓글을 등록하지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setSending(false)
    }
  }

  return <section className="talk-comments" aria-label="댓글">
    <form onSubmit={submit}>
      <textarea aria-label="댓글 내용" placeholder="댓글을 입력해 주세요" rows={2}
        value={body} disabled={sending} onChange={event => setBody(event.target.value)} />
      <div className="talk-compose-actions">
        <small className={length > COMMENT_LIMIT ? 'talk-over-limit' : undefined}>{length}/{COMMENT_LIMIT}</small>
        <button type="submit" className="tb-btn on" disabled={!length || length > COMMENT_LIMIT || loading || sending}>
          {sending ? '등록 중…' : '댓글 등록'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
    {loading && <p role="status">댓글을 불러오는 중…</p>}
    {failed && <button type="button" className="tb-btn" disabled={sending} onClick={() => void load()}>댓글 다시 불러오기</button>}
    {!failed && !loading && entries.length === 0 && <p>아직 댓글이 없어요.</p>}
    {entries.map(comment => <div className="talk-comment" key={comment.id}>
      <TalkByline author={comment.author_id} date={comment.created_at} me={userId} now={now}
        profile={comment.author_id === userId ? ownProfile ?? comment.profile : comment.profile} />
      <p className="talk-body">{comment.body}</p>
    </div>)}
    {more && !failed && <button type="button" className="tb-btn" disabled={loading || sending}
      onClick={() => void load(entries.at(-1)?.id)}>이전 댓글 보기</button>}
  </section>
}

export default function TalkDialog({ userId, savedProfile, onEditProfile, onClose }: {
  userId: string
  savedProfile?: TalkProfile
  onEditProfile: () => void
  onClose: () => void
}) {
  const { entries, setEntries, loading, failed, more, load } = useTalkPage(loadTalkPosts)
  const [openComments, setOpenComments] = useState<number | null>(null)
  const [body, setBody] = useState('')
  const [photo, setPhoto] = useState<File>()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [initialProfile, setInitialProfile] = useState<TalkProfile>()
  const ownProfile = savedProfile ?? initialProfile
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    let active = true
    void loadTalkProfile(userId).then(profile => { if (active) setInitialProfile(profile) }).catch(() => {})
    return () => { active = false }
  }, [userId])
  const photoInput = useRef<HTMLInputElement>(null)
  const length = talkLength(body)
  const canPost = Boolean(length || photo) && length <= POST_LIMIT && !sending && !loading && !failed

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canPost) return
    setSending(true)
    setError('')
    try {
      const post = await addTalkPost(userId, body, photo)
      setEntries(previous => [post, ...previous])
      setBody('')
      setPhoto(undefined)
      if (photoInput.current) photoInput.current.value = ''
    } catch {
      setError('게시글을 올리지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setSending(false)
    }
  }

  return <AnalysisDialog title="Talk" className="talk-dialog" closeText="×" onClose={() => { if (!sending) onClose() }}>
    <form className="talk-compose" onSubmit={submit}>
      <textarea aria-label="게시글 내용" placeholder="오늘의 시장 이야기를 나눠보세요" rows={3}
        value={body} disabled={sending} onChange={event => setBody(event.target.value)} />
      <div className="talk-compose-actions">
        <input ref={photoInput} type="file" hidden accept={TALK_PHOTO_TYPES}
          disabled={sending} onChange={event => {
            const file = event.target.files?.[0]
            const issue = file && validateTalkPhoto(file)
            setError(issue ?? '')
            setPhoto(issue ? undefined : file)
            if (issue) event.target.value = ''
          }} />
        <button type="button" className="tb-btn talk-photo-picker" disabled={sending} onClick={() => photoInput.current?.click()}>
          {photo ? '사진 변경' : '사진 첨부'}
        </button>
        {photo && <span className="talk-attached-photo" title={photo.name}>{photo.name}</span>}
        <small className={length > POST_LIMIT ? 'talk-over-limit' : undefined}>{length}/{POST_LIMIT}</small>
        <button type="submit" className="tb-btn on" disabled={!canPost}>{sending ? '게시 중…' : '게시하기'}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
    <div className="talk-feed-heading">
      <h3>게시글</h3>
      <div className="talk-feed-actions">
        <button type="button" className="tb-btn" disabled={sending} onClick={onEditProfile}>프로필 수정</button>
        <button type="button" className="tb-btn" disabled={loading || sending} onClick={() => void load()}>새로고침</button>
      </div>
    </div>
    {loading && <p role="status">게시글을 불러오는 중…</p>}
    {failed && <p role="alert">게시글을 불러오지 못했습니다. 새로고침해 주세요.</p>}
    {!failed && !loading && entries.length === 0 && <p>아직 게시글이 없어요.</p>}
    <div className="talk-feed">
      {entries.map(post => <article className="talk-post" key={post.id}>
        <TalkByline author={post.author_id} date={post.created_at} me={userId} now={now}
          profile={post.author_id === userId ? ownProfile ?? post.profile : post.profile} />
        {post.body && <p className="talk-body">{post.body}</p>}
        {post.image_path && <TalkPhoto path={post.image_path} />}
        <button type="button" className="tb-btn talk-comment-toggle" aria-expanded={openComments === post.id}
          onClick={() => setOpenComments(current => current === post.id ? null : post.id)}>
          {openComments === post.id ? '댓글 닫기' : '댓글 보기·달기'}
        </button>
        {openComments === post.id && <TalkComments postId={post.id} userId={userId} now={now} ownProfile={ownProfile} />}
      </article>)}
    </div>
    {more && !failed && <button type="button" className="tb-btn talk-more" disabled={loading || sending}
      onClick={() => void load(entries.at(-1)?.id)}>이전 게시글 보기</button>}
  </AnalysisDialog>
}
