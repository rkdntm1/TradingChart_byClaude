import { supabase } from './supabase'

const POSTS = 'chartview_talk_posts'
const COMMENTS = 'chartview_talk_comments'
const PHOTOS = 'chartview-talk'
const PROFILES = 'chartview_talk_profiles'
const AVATARS = 'chartview-talk-avatars'
export const POST_LIMIT = 500
export const COMMENT_LIMIT = 500
export const TALK_PAGE_SIZE = 12
const PHOTO_LIMIT = 5 * 1024 * 1024
const AVATAR_LIMIT = 2 * 1024 * 1024
const extensions = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif'],
])
export const TALK_PHOTO_TYPES = [...extensions.keys()].join(',')

export type TalkProfile = { user_id: string; handle: string; avatar_path: string | null }
export type TalkBadge = 'newcomer' | 'beginner' | 'influencer' | 'activist' | 'kkeol'
type TalkEntry = { id: number; author_id: string; body: string; created_at: string; profile?: TalkProfile; badges?: TalkBadge[] }
export type TalkPost = TalkEntry & { image_path: string | null; like_count: number; comment_count: number; liked: boolean }
export type TalkComment = TalkEntry
export type TalkMention = {
  id: number
  post_id: number
  comment_id: number | null
  sender_handle: string | null
  body: string
  created_at: string
}

function client() {
  if (!supabase) throw new Error('Talk is unavailable')
  return supabase
}

export function talkLength(value: string) {
  return [...value.normalize('NFC').trim()].length
}

export function validateTalkPhoto(file: File, avatar = false) {
  if (!extensions.has(file.type)) return 'JPG, PNG, WebP 또는 GIF 사진을 선택해 주세요.'
  if (file.size === 0 || file.size > (avatar ? AVATAR_LIMIT : PHOTO_LIMIT)) {
    return avatar ? '프로필 사진은 2MB 이하로 올릴 수 있습니다.' : '사진은 5MB 이하로 올릴 수 있습니다.'
  }
}

const TALK_HANDLE_PATTERN = '[a-z0-9_가-힣ㄱ-ㅎㅏ-ㅣ]{3,20}'
export function normalizeTalkHandle(value: string) { return value.trim().toLowerCase().normalize('NFC') }
const handlePattern = new RegExp(`^${TALK_HANDLE_PATTERN}$`)
export function isTalkHandle(value: string) { return handlePattern.test(value) }

const mentions = new RegExp(`(?<![\\p{L}\\p{N}_+.@-])(@${TALK_HANDLE_PATTERN})(?![\\p{L}\\p{N}_])`, 'giu')
export function splitTalkMentions(value: string) { return value.split(mentions) }

export function formatTalkAge(date: string, now: number) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(date)) / 1000))
  if (seconds < 1) return '방금 전'
  if (seconds < 60) return `${seconds}초 전`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분 전`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}시간 전`
  return `${Math.floor(seconds / 86400)}일 전`
}

async function loadTalkProfiles(ids: string[]) {
  const { data, error } = await client().from(PROFILES).select('user_id,handle,avatar_path').in('user_id', ids)
  if (error) throw error
  return new Map((data as TalkProfile[]).map(profile => [profile.user_id, profile]))
}

export async function loadTalkMentions(userId: string) {
  const { data, error } = await client().from('chartview_talk_mentions')
    .select('id,post_id,comment_id,sender_handle,body,created_at').eq('recipient_id', userId)
    .order('id', { ascending: false }).limit(30)
  if (error?.code === 'PGRST205') return []
  if (error) throw error
  return data as TalkMention[]
}

export async function loadTalkProfile(id: string) {
  return (await loadTalkProfiles([id])).get(id)
}

async function withProfiles<T extends TalkEntry>(entries: T[]) {
  if (!entries.length) return entries
  const ids = [...new Set(entries.map(entry => entry.author_id))]
  const [profiles, ranking] = await Promise.all([
    loadTalkProfiles(ids),
    client().rpc('chartview_talk_badges', { p_user_ids: ids }),
  ])
  const badges = new Map(((ranking.data ?? []) as { user_id: string; badges: TalkBadge[] }[])
    .map(member => [member.user_id, member.badges]))
  return entries.map(entry => ({ ...entry, profile: profiles.get(entry.author_id), badges: badges.get(entry.author_id) }))
}

export async function saveTalkProfile(userId: string, handle: string, photo?: File | null): Promise<TalkProfile> {
  if (!isTalkHandle(handle)) throw new Error('Invalid Talk handle')
  const db = client()
  const avatars = db.storage.from(AVATARS)
  let path: string | null = null
  if (photo) {
    if (validateTalkPhoto(photo, true)) throw new Error('Invalid avatar')
    path = userId + '/' + crypto.randomUUID() + '.' + extensions.get(photo.type)
    const { error } = await avatars.upload(path, photo)
    if (error) throw error
  }
  const { data, error } = await db.rpc('chartview_save_talk_profile', {
    p_handle: handle, p_change_avatar: photo !== undefined, p_avatar_path: path,
  }).single<{ handle: string; avatar_path: string | null; previous_avatar_path: string | null }>()
  if (error) {
    if (path) await avatars.remove([path]).catch(() => {})
    throw error
  }
  if (data.previous_avatar_path && data.previous_avatar_path !== data.avatar_path) {
    await avatars.remove([data.previous_avatar_path]).catch(() => {})
  }
  return { user_id: userId, handle: data.handle, avatar_path: data.avatar_path }
}

export async function loadTalkPosts(before?: number, visibleIds?: number[]) {
  const { data, error } = await client().rpc('chartview_talk_feed', {
    p_before: before ?? null, p_visible_ids: visibleIds ?? null,
  })
  if (error) throw error
  const posts = await withProfiles(data as (TalkPost & { pinned: boolean; recent: boolean })[])
  const recent = posts.filter(post => post.recent)
  return {
    pinned: posts.find(post => post.pinned),
    posts: posts.filter(post => !post.pinned),
    nextBefore: recent.length === TALK_PAGE_SIZE ? recent.at(-1)?.id : undefined,
  }
}

export function mergeTalkPosts(previous: TalkPost[], page: TalkPost[]) {
  const posts = new Map(previous.map(post => [post.id, post]))
  for (const post of page) posts.set(post.id, post)
  return [...posts.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)
}

export async function setTalkLike(postId: number, liked: boolean) {
  const { data, error } = await client().rpc('chartview_set_talk_like', { p_post_id: postId, p_liked: liked })
    .single<Pick<TalkPost, 'like_count' | 'liked'>>()
  if (error) throw error
  return data
}

export async function loadTalkComments(postId: number, before?: number) {
  let query = client().from(COMMENTS).select('id,author_id,body,created_at').eq('post_id', postId)
  if (before !== undefined) query = query.lt('id', before)
  const { data, error } = await query.order('id', { ascending: false }).limit(TALK_PAGE_SIZE)
  if (error) throw error
  return withProfiles(data as TalkComment[])
}

export async function loadTalkComment(postId: number, commentId: number) {
  const { data, error } = await client().from(COMMENTS).select('id,author_id,body,created_at')
    .eq('post_id', postId).eq('id', commentId).maybeSingle<TalkComment>()
  if (error) throw error
  return data ? (await withProfiles([data]))[0] : null
}

export async function loadTalkCommentCount(postId: number) {
  const { data, error } = await client().from(POSTS).select('comment_count').eq('id', postId).single()
  if (error) throw error
  return data.comment_count as number
}

export async function addTalkPost(userId: string, text: string, photo?: File) {
  const body = text.normalize('NFC').trim()
  if (talkLength(body) > POST_LIMIT || (!body && !photo)) throw new Error('Invalid post')
  const db = client()
  const image_path = photo ? await uploadTalkPhoto(userId, photo) : null
  const { data, error } = await db.from(POSTS).insert({ body, image_path })
    .select('id,author_id,body,created_at,image_path,like_count,comment_count').single()
  if (error) {
    // Storage RLS protects an attachment if the insert succeeded but its response was lost.
    if (image_path) await removeTalkPhoto(image_path)
    throw error
  }
  return { ...data, liked: false } as TalkPost
}

async function uploadTalkPhoto(userId: string, photo: File) {
  if (validateTalkPhoto(photo)) throw new Error('Invalid photo')
  const path = userId + '/' + crypto.randomUUID() + '.' + extensions.get(photo.type)
  const { error } = await client().storage.from(PHOTOS).upload(path, photo)
  if (error) throw error
  return path
}

async function removeTalkPhoto(path: string) {
  await client().storage.from(PHOTOS).remove([path]).catch(() => {})
}

export async function editTalkPost(post: TalkPost, userId: string, text: string, photo?: File | null) {
  const body = text.normalize('NFC').trim()
  const keepsPhoto = photo === undefined && post.image_path !== null
  if (talkLength(body) > POST_LIMIT || (!body && !photo && !keepsPhoto)) throw new Error('Invalid post')
  const path = photo ? await uploadTalkPhoto(userId, photo) : null
  const { data, error } = await client().rpc('chartview_edit_talk_post', {
    p_id: post.id, p_body: body, p_change_image: photo !== undefined, p_image_path: path,
  }).single<{ body: string; image_path: string | null; previous_image_path: string | null }>()
  if (error) {
    if (path) await removeTalkPhoto(path)
    throw error
  }
  if (data.previous_image_path && data.previous_image_path !== data.image_path) {
    await removeTalkPhoto(data.previous_image_path)
  }
  return { body: data.body, image_path: data.image_path }
}

export async function deleteTalkPost(id: number) {
  const { data, error } = await client().from(POSTS).delete().eq('id', id).select('image_path').single()
  if (error) throw error
  if (data.image_path) await removeTalkPhoto(data.image_path)
}

export async function addTalkComment(postId: number, text: string) {
  const body = text.normalize('NFC').trim()
  if (!body || talkLength(body) > COMMENT_LIMIT) throw new Error('Invalid comment')
  const { data, error } = await client().from(COMMENTS).insert({ body, post_id: postId })
    .select('id,author_id,body,created_at').single()
  if (error) throw error
  return data as TalkComment
}

export async function editTalkComment(id: number, text: string) {
  const body = text.normalize('NFC').trim()
  if (!body || talkLength(body) > COMMENT_LIMIT) throw new Error('Invalid comment')
  const { data, error } = await client().from(COMMENTS).update({ body }).eq('id', id).select('body').single()
  if (error) throw error
  return data.body as string
}

export async function deleteTalkComment(id: number) {
  const { error } = await client().from(COMMENTS).delete().eq('id', id).select('id').single()
  if (error) throw error
}

export async function downloadTalkPhoto(path: string, signal: AbortSignal) {
  const { data, error } = await client().storage.from(PHOTOS).download(path, {}, { signal })
  if (error) throw error
  return data
}

export async function downloadTalkAvatar(path: string) {
  const { data, error } = await client().storage.from(AVATARS).download(path)
  if (error) throw error
  return data
}
