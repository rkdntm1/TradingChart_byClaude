import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { addTalkComment, addTalkPost, COMMENT_LIMIT, downloadTalkPhoto, formatTalkAge, loadTalkComment, loadTalkCommentCount, loadTalkComments, loadTalkPosts,
  mergeTalkPosts, POST_LIMIT, setTalkLike, splitTalkMentions, TALK_PAGE_SIZE, TALK_PHOTO_TYPES, talkLength,
  validateTalkPhoto, type TalkBadge, type TalkComment, type TalkMention, type TalkPost, type TalkProfile } from '../lib/talk'
import AnalysisDialog from './AnalysisDialog'
import TalkAvatar from './TalkAvatar'
import TalkImageViewer from './TalkImageViewer'
import TalkItemDialog, { type TalkItemAction } from './TalkItemDialog'

const talkTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Seoul',
})
const TALK_REFRESH_MS = 5000

function useMentionFocus<T extends HTMLElement>(visible: boolean) {
  const target = useRef<T>(null)
  useEffect(() => {
    if (!visible) return
    const frame = requestAnimationFrame(() => {
      target.current?.focus({ preventScroll: true })
      target.current?.scrollIntoView({ block: 'center', inline: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [visible])
  return target
}

function useTalkPage<T extends { id: number }>(fetchPage: (before?: number) => Promise<T[]>) {
  const [entries, setEntries] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [more, setMore] = useState(false)
  const request = useRef(0)
  const pending = useRef(false)

  const load = useCallback(async (before?: number, refresh = false) => {
    if (pending.current) return
    pending.current = true
    const current = ++request.current
    if (!refresh) setLoading(true)
    try {
      const page = await fetchPage(before)
      if (current !== request.current) return
      setEntries(items => {
        if (!refresh && before === undefined) return page
        const older = refresh ? items.filter(item => page.length === TALK_PAGE_SIZE && item.id < page.at(-1)!.id) : items
        const entries = new Map(older.map(item => [item.id, item]))
        for (const item of page) entries.set(item.id, item)
        return [...entries.values()].sort((a, b) => b.id - a.id)
      })
      if (!refresh) setMore(page.length === TALK_PAGE_SIZE)
      setFailed(false)
    } catch {
      if (current === request.current && !refresh) setFailed(true)
    } finally {
      if (current === request.current) {
        pending.current = false
        setLoading(false)
      }
    }
  }, [fetchPage])

  useEffect(() => {
    void load()
    return () => { request.current++; pending.current = false }
  }, [load])

  const cancelLoad = () => { request.current++; pending.current = false; setLoading(false) }
  return { entries, setEntries, loading, failed, more, load, cancelLoad }
}

function useTalkFeed(targetPostId?: number) {
  const [entries, setEntries] = useState<TalkPost[]>([])
  const [pinned, setPinned] = useState<TalkPost>()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [failed, setFailed] = useState(false)
  const [nextBefore, setNextBefore] = useState<number>()
  const ready = useRef(false)
  const inFlight = useRef<symbol>(undefined)
  const cachedPosts = useRef<TalkPost[]>([])
  useEffect(() => { cachedPosts.current = entries }, [entries])

  const load = useCallback(async (before?: number, refresh?: 'manual' | 'auto') => {
    if (inFlight.current) return
    const request = Symbol()
    inFlight.current = request
    if (refresh) setRefreshing(true)
    else setLoading(true)
    try {
      const visibleIds = before === undefined ? [...new Set([
        ...(targetPostId === undefined ? [] : [targetPostId]),
        ...cachedPosts.current.slice(0, 899).map(post => post.id),
      ])] : []
      const checked = new Set(visibleIds)
      const page = await loadTalkPosts(before, visibleIds)
      if (inFlight.current !== request) return
      setEntries(previous => mergeTalkPosts(previous.filter(post => !checked.has(post.id)), page.posts))
      if (before === undefined) setPinned(page.pinned)
      if (!ready.current || before !== undefined) setNextBefore(page.nextBefore)
      ready.current = true
      setFailed(false)
    } catch {
      if (refresh !== 'auto' && inFlight.current === request) setFailed(true)
    } finally {
      if (inFlight.current === request) {
        inFlight.current = undefined
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [targetPostId])

  useEffect(() => {
    void load()
    return () => { inFlight.current = undefined }
  }, [load])

  return { entries, setEntries, pinned, setPinned, loading, refreshing, failed, nextBefore, load }
}

function TalkBody({ text }: { text: string }) {
  return <p className="talk-body">{splitTalkMentions(text).map((part, index) =>
    index % 2 ? <strong className="talk-mention" key={index}>{part}</strong> : part,
  )}</p>
}

const BADGES: Record<TalkBadge, { name: string; description: string }> = {
  newcomer: { name: '신참', description: '가입한 지 7일이 지나지 않은 회원' },
  beginner: { name: '초보투자자', description: '가입 7일이 지나면 받는 기본 배지' },
  influencer: { name: '인플루언서', description: 'Talk 게시글에서 받은 좋아요 합계 1위' },
  activist: { name: '활동가', description: 'Talk 게시글을 가장 많이 올린 회원' },
  kkeol: { name: '껄쟁이', description: 'Talk 게시글에 ‘껄’을 가장 많이 쓴 회원' },
}

function MemberBadge({ badge }: { badge: TalkBadge }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)
  const pinned = useRef(false)
  const [open, setOpen] = useState(false)
  const close = () => { pinned.current = false; setOpen(false) }
  const { name, description } = BADGES[badge]

  useLayoutEffect(() => {
    const trigger = button.current
    const tooltip = bubble.current
    if (!open || !trigger || !tooltip) return
    tooltip.showPopover?.()
    const anchor = trigger.getBoundingClientRect()
    const { width, height } = tooltip.getBoundingClientRect()
    const center = anchor.left + anchor.width / 2
    const left = Math.max(8, Math.min(center - width / 2, document.documentElement.clientWidth - width - 8))
    tooltip.style.left = `${left}px`
    tooltip.style.top = `${Math.max(4, anchor.top - height - 7)}px`
    tooltip.style.setProperty('--badge-arrow', `${center - left}px`)
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !trigger.contains(event.target) && !tooltip.contains(event.target)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      close()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      tooltip.hidePopover?.()
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape, true)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return <span className="talk-badge-anchor"
    onPointerLeave={event => { if (event.pointerType !== 'touch' && !pinned.current) setOpen(false) }}>
    <button ref={button} type="button" className="talk-member-badge" data-badge={badge}
      aria-describedby={id} aria-expanded={open}
      onPointerEnter={event => { if (event.pointerType !== 'touch') setOpen(true) }}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setOpen(true) }}
      onBlur={close}
      onClick={() => {
        if (pinned.current) close()
        else { pinned.current = true; setOpen(true) }
      }}>{name}</button>
    <span ref={bubble} id={id} className="talk-badge-tooltip" role="tooltip" popover="manual" hidden={!open}>
      {description}
    </span>
  </span>
}

function TalkByline({ author, date, me, now, profile, badges }: {
  author: string; date: string; me: string; now: number; profile?: TalkProfile; badges?: TalkBadge[]
}) {
  return <div className="talk-byline">
    <TalkAvatar expandable path={profile?.avatar_path} fallback={author === me ? '나' : author.slice(0, 2).toUpperCase()} />
    <strong>{profile ? '@' + profile.handle : author === me ? '나' : '회원 ' + author.slice(0, 8)}</strong>
    {badges?.map(badge => <MemberBadge badge={badge} key={badge} />)}
    <time dateTime={date} title={talkTime.format(new Date(date))}>{formatTalkAge(date, now)}</time>
  </div>
}

function TalkPhoto({ path }: { path: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [photo, setPhoto] = useState<{ status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; url: string }>({ status: 'idle' })
  const [attempt, setAttempt] = useState(0)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const controller = new AbortController()
    let objectUrl = ''
    const load = async () => {
      setPhoto({ status: 'loading' })
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])
      try {
        const blob = await downloadTalkPhoto(path, signal)
        signal.throwIfAborted()
        objectUrl = URL.createObjectURL(blob)
        setPhoto({ status: 'ready', url: objectUrl })
      } catch {
        if (!controller.signal.aborted) setPhoto({ status: 'failed' })
      }
    }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      void load()
    }, { rootMargin: '120px' })
    if (attempt > 0) void load()
    else observer.observe(element)
    return () => {
      controller.abort()
      observer.disconnect()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path, attempt])

  return <div ref={ref} className="talk-photo">
    {photo.status === 'ready' ? <button type="button" className="talk-photo-open" aria-label="첨부 사진 전체화면 보기"
      aria-haspopup="dialog" onClick={() => setExpanded(true)}>
      <img src={photo.url} alt="게시글 첨부 사진" onError={() => {
        setExpanded(false)
        setPhoto({ status: 'failed' })
      }} />
    </button> : photo.status === 'failed' ? <div className="talk-photo-retry">
      <span role="status">사진을 불러오지 못했습니다.</span>
      <button type="button" className="tb-btn" onClick={() => {
        setPhoto({ status: 'loading' })
        setAttempt(value => value + 1)
      }}>다시 시도</button>
    </div> : photo.status === 'loading' ? <span role="status">사진을 불러오는 중…</span> : '첨부 사진'}
    {expanded && photo.status === 'ready' && <TalkImageViewer title="첨부 사진" src={photo.url} onClose={() => setExpanded(false)} />}
  </div>
}

function TalkComments({ postId, userId, now, ownProfile, onCountChange, targetCommentId }: {
  postId: number; userId: string; now: number; ownProfile?: TalkProfile; onCountChange: (postId: number, delta: number) => void
  targetCommentId?: number
}) {
  const fetchPage = useCallback((before?: number) => loadTalkComments(postId, before), [postId])
  const { entries, setEntries, loading, failed, more, load, cancelLoad } = useTalkPage(fetchPage)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [action, setAction] = useState<TalkItemAction<TalkComment>>()
  const [targetComment, setTargetComment] = useState<TalkComment | null>()
  const [targetFailed, setTargetFailed] = useState(false)
  useEffect(() => {
    if (targetCommentId === undefined) return
    let active = true
    void loadTalkComment(postId, targetCommentId).then(comment => {
      if (active) setTargetComment(comment)
    }).catch(() => { if (active) setTargetFailed(true) })
    return () => { active = false }
  }, [postId, targetCommentId])
  const comments = targetComment && !entries.some(entry => entry.id === targetComment.id)
    ? [...entries, targetComment].sort((a, b) => b.id - a.id) : entries
  const hasTarget = comments.some(comment => comment.id === targetCommentId)
  const targetRef = useMentionFocus<HTMLDivElement>(hasTarget)
  const length = talkLength(body)
  useEffect(() => {
    if (sending || failed || action) return
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(undefined, true)
    }, TALK_REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [load, sending, failed, action])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!length || length > COMMENT_LIMIT || sending || loading) return
    setSending(true)
    setError('')
    try {
      const comment = await addTalkComment(postId, body)
      cancelLoad()
      setEntries(previous => [comment, ...previous.filter(item => item.id !== comment.id)])
      onCountChange(postId, 1)
      setBody('')
    } catch {
      setError('댓글을 등록하지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setSending(false)
    }
  }

  return <section className="talk-comments" id={`talk-comments-${postId}`} aria-labelledby={`talk-comments-title-${postId}`}>
    <h4 id={`talk-comments-title-${postId}`}>댓글</h4>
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
    {targetCommentId !== undefined && !hasTarget && (targetFailed || targetComment === null) &&
      <p role="status">멘션된 댓글을 불러올 수 없습니다.</p>}
    {failed && <button type="button" className="tb-btn" disabled={sending} onClick={() => void load()}>댓글 다시 불러오기</button>}
    {!failed && !loading && comments.length === 0 && <p>아직 댓글이 없어요.</p>}
    {comments.map(comment => <div className="talk-comment" key={comment.id}
      ref={comment.id === targetCommentId ? targetRef : undefined}
      tabIndex={comment.id === targetCommentId ? -1 : undefined}>
      <TalkByline author={comment.author_id} date={comment.created_at} me={userId} now={now} badges={comment.badges}
        profile={comment.author_id === userId ? ownProfile ?? comment.profile : comment.profile} />
      <TalkBody text={comment.body} />
      {comment.author_id === userId && <div className="talk-item-controls">
        <button type="button" className="tb-btn" disabled={sending} onClick={() => setAction({ mode: 'edit', item: comment })}>댓글 수정</button>
        <button type="button" className="tb-btn" disabled={sending} onClick={() => setAction({ mode: 'delete', item: comment })}>댓글 삭제</button>
      </div>}
    </div>)}
    {more && !failed && <button type="button" className="tb-btn" disabled={loading || sending}
      onClick={() => void load(entries.at(-1)?.id)}>이전 댓글 보기</button>}
    {action && <TalkItemDialog action={action} userId={userId} onClose={() => setAction(undefined)} onSave={changes => {
      cancelLoad()
      setEntries(previous => previous.map(comment => comment.id === action.item.id ? { ...comment, body: changes.body } : comment))
      setAction(undefined)
    }} onDelete={() => {
      cancelLoad()
      setEntries(previous => previous.filter(comment => comment.id !== action.item.id))
      onCountChange(postId, -1)
      setAction(undefined)
    }} />}
  </section>
}

export default function TalkDialog({ userId, ownProfile, onEditProfile, onClose, mention }: {
  userId: string
  ownProfile?: TalkProfile
  onEditProfile: () => void
  onClose: () => void
  mention?: TalkMention
}) {
  const { entries, setEntries, pinned, setPinned, loading, refreshing, failed, nextBefore, load } = useTalkFeed(mention?.post_id)
  const [openComments, setOpenComments] = useState<number | null>(mention?.comment_id != null ? mention.post_id : null)
  const [body, setBody] = useState('')
  const [photo, setPhoto] = useState<File>()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [liking, setLiking] = useState<number | null>(null)
  const [likeError, setLikeError] = useState('')
  const [action, setAction] = useState<TalkItemAction<TalkPost>>()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (sending || liking !== null || action) return
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(undefined, 'auto')
    }, TALK_REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [load, sending, liking, action])
  const photoInput = useRef<HTMLInputElement>(null)
  const previewPhoto = useCallback((image: HTMLImageElement | null) => {
    if (!image || !photo) return
    const url = URL.createObjectURL(photo)
    image.src = url
    return () => URL.revokeObjectURL(url)
  }, [photo])
  const length = talkLength(body)
  const canPost = Boolean(length || photo) && length <= POST_LIMIT && !sending && !loading && !failed

  const attachPhoto = (file?: File) => {
    if (!file || sending) return
    const issue = validateTalkPhoto(file)
    setError(issue ?? '')
    if (!issue) setPhoto(file)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canPost) return
    setSending(true)
    setError('')
    try {
      const post = await addTalkPost(userId, body, photo)
      setEntries(previous => mergeTalkPosts(previous, [post]))
      setBody('')
      setPhoto(undefined)
      if (photoInput.current) photoInput.current.value = ''
    } catch {
      setError('게시글을 올리지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setSending(false)
    }
  }

  const changeCommentCount = (id: number, delta: number) => {
    const updateCount = (count?: number) => {
      const update = (post: TalkPost) => post.id === id ? { ...post, comment_count: count ?? Math.max(0, post.comment_count + delta) } : post
      setEntries(previous => previous.map(update))
      setPinned(previous => previous && update(previous))
    }
    void loadTalkCommentCount(id).then(updateCount).catch(() => updateCount())
  }

  const toggleLike = async (post: TalkPost) => {
    if (liking !== null || loading || refreshing) return
    setLiking(post.id)
    setLikeError('')
    try {
      const reaction = await setTalkLike(post.id, !post.liked)
      setEntries(previous => previous.map(item => item.id === post.id ? { ...item, ...reaction } : item))
      setPinned(previous => previous?.id === post.id ? { ...previous, ...reaction } : previous)
      await load(undefined, 'auto')
    } catch {
      setLikeError('좋아요를 저장하지 못했습니다. 다시 시도해 주세요.')
    } finally {
      setLiking(null)
    }
  }

  const feed = pinned ? [pinned, ...entries.filter(post => post.id !== pinned.id)] : entries
  const hasTarget = feed.some(post => post.id === mention?.post_id)
  const targetRef = useMentionFocus<HTMLElement>(hasTarget && mention?.comment_id === null)

  return <AnalysisDialog title="Talk" className="talk-dialog" closeText="×" onClose={() => { if (!sending) onClose() }}>
    <form className="talk-compose" onSubmit={submit} onPaste={event => {
      const image = Array.from(event.clipboardData.files).find(file => file.type.startsWith('image/'))
        ?? Array.from(event.clipboardData.items)
          .find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
      if (!image) return
      event.preventDefault()
      attachPhoto(image)
    }}>
      <textarea aria-label="게시글 내용" placeholder="게시글을 입력하거나 사진을 붙여넣으세요" rows={3}
        value={body} disabled={sending} onChange={event => setBody(event.target.value)} />
      {photo && <div className="talk-attachment" title={photo.name}>
        <img ref={previewPhoto} alt="첨부 사진 미리보기" />
        <button type="button" aria-label="첨부 사진 제거" disabled={sending} onClick={() => {
          setPhoto(undefined)
          setError('')
        }}>×</button>
      </div>}
      <div className="talk-compose-actions">
        <input ref={photoInput} type="file" hidden accept={TALK_PHOTO_TYPES}
          disabled={sending} onChange={event => {
            attachPhoto(event.currentTarget.files?.[0])
            event.currentTarget.value = ''
          }} />
        <button type="button" className="tb-btn talk-photo-picker" disabled={sending} onClick={() => photoInput.current?.click()}>
          {photo ? '사진 변경' : '사진 첨부'}
        </button>
        <small className={length > POST_LIMIT ? 'talk-over-limit' : undefined}>{length}/{POST_LIMIT}</small>
        <button type="submit" className="tb-btn on" disabled={!canPost}>{sending ? '게시 중…' : '게시하기'}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
    <div className="talk-feed-heading">
      <h3>게시글</h3>
      <div className="talk-feed-actions">
        <button type="button" className="tb-btn" disabled={sending} onClick={onEditProfile}>프로필 수정</button>
        <button type="button" className={`tb-btn talk-refresh${refreshing ? ' is-refreshing' : ''}`}
          aria-label="게시글 새로고침" title="게시글 새로고침" aria-busy={refreshing}
          disabled={loading || refreshing || sending || liking !== null} onClick={() => void load(undefined, 'manual')}>
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6" />
          </svg>
        </button>
      </div>
    </div>
    {loading && <p role="status">게시글을 불러오는 중…</p>}
    {failed && <p role="alert">게시글을 불러오지 못했습니다. 새로고침해 주세요.</p>}
    {mention && !loading && !failed && !hasTarget && <p role="status">멘션된 게시글을 불러올 수 없습니다.</p>}
    {likeError && <p role="alert">{likeError}</p>}
    {!failed && !loading && feed.length === 0 && <p>아직 게시글이 없어요.</p>}
    <div className="talk-feed">
      {feed.map(post => <article className="talk-post" key={post.id}
        ref={post.id === mention?.post_id && mention.comment_id === null ? targetRef : undefined}
        tabIndex={post.id === mention?.post_id && mention.comment_id === null ? -1 : undefined}>
        {pinned?.id === post.id && <div className="talk-pinned-label">좋아요 1위</div>}
        <TalkByline author={post.author_id} date={post.created_at} me={userId} now={now} badges={post.badges}
          profile={post.author_id === userId ? ownProfile ?? post.profile : post.profile} />
        {post.body && <TalkBody text={post.body} />}
        {post.image_path && <TalkPhoto key={post.image_path} path={post.image_path} />}
        <div className="talk-post-actions">
          <button type="button" className="tb-btn talk-like" aria-pressed={post.liked} aria-label={`좋아요 ${post.like_count}개`}
            disabled={loading || refreshing || liking !== null} onClick={() => void toggleLike(post)}>
            <svg viewBox="0 0 24 24" width="17" height="17" fill={post.liked ? 'currentColor' : 'none'}
              stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20 4.5 13a4.8 4.8 0 0 1 6.8-6.8l.7.7.7-.7a4.8 4.8 0 0 1 6.8 6.8Z" />
            </svg>
            {post.like_count}
          </button>
          <button type="button" className="tb-btn talk-comment-toggle" aria-expanded={openComments === post.id}
            aria-controls={openComments === post.id ? `talk-comments-${post.id}` : undefined}
            aria-label={openComments === post.id ? '댓글 닫기' : `댓글 ${post.comment_count}개 열기`}
            onClick={() => setOpenComments(current => current === post.id ? null : post.id)}>
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.8-4.1A8.5 8.5 0 1 1 21 11.5Z" />
            </svg>
            {post.comment_count > 0 && <span>{post.comment_count}</span>}
          </button>
          {post.author_id === userId && <div className="talk-item-controls">
            <button type="button" className="tb-btn" disabled={loading || refreshing || liking !== null}
              onClick={() => setAction({ mode: 'edit', item: post })}>수정</button>
            <button type="button" className="tb-btn" disabled={loading || refreshing || liking !== null}
              onClick={() => setAction({ mode: 'delete', item: post })}>삭제</button>
          </div>}
        </div>
        {openComments === post.id && <TalkComments postId={post.id} userId={userId} now={now} ownProfile={ownProfile}
          targetCommentId={post.id === mention?.post_id ? mention.comment_id ?? undefined : undefined}
          onCountChange={changeCommentCount} />}
      </article>)}
    </div>
    {nextBefore !== undefined && !failed && <button type="button" className="tb-btn talk-more" disabled={loading || refreshing || sending || liking !== null}
      onClick={() => void load(nextBefore)}>이전 게시글 보기</button>}
    {action && <TalkItemDialog action={action} userId={userId} onClose={() => setAction(undefined)} onSave={changes => {
      const update = (post: TalkPost) => post.id === action.item.id ? { ...post, ...changes } : post
      setEntries(previous => previous.map(update))
      setPinned(previous => previous && update(previous))
      setAction(undefined)
    }} onDelete={() => {
      setEntries(previous => previous.filter(post => post.id !== action.item.id))
      setPinned(previous => previous?.id === action.item.id ? undefined : previous)
      setOpenComments(previous => previous === action.item.id ? null : previous)
      setAction(undefined)
      void load(undefined, 'auto')
    }} />}
  </AnalysisDialog>
}
