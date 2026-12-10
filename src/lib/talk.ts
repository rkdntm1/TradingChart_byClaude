import { supabase } from './supabase'

const POSTS = 'chartview_talk_posts'
const COMMENTS = 'chartview_talk_comments'
const PHOTOS = 'chartview-talk'
const PROFILES = 'chartview_talk_profiles'
const AVATARS = 'chartview-talk-avatars'
export const POST_LIMIT = 100
export const COMMENT_LIMIT = 500
export const TALK_PAGE_SIZE = 12
const PHOTO_LIMIT = 5 * 1024 * 1024
const AVATAR_LIMIT = 2 * 1024 * 1024
const extensions = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif'],
])
export const TALK_PHOTO_TYPES = [...extensions.keys()].join(',')

export type TalkProfile = { user_id: string; handle: string; avatar_path: string | null }
type TalkEntry = { id: number; author_id: string; body: string; created_at: string; profile?: TalkProfile }
export type TalkPost = TalkEntry & { image_path: string | null }
export type TalkComment = TalkEntry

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

export const TALK_HANDLE_PATTERN = '[a-z0-9_]{3,20}'
export function normalizeTalkHandle(value: string) { return value.trim().toLowerCase() }
const handlePattern = new RegExp(`^${TALK_HANDLE_PATTERN}$`)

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

export async function loadTalkProfile(id: string) {
  return (await loadTalkProfiles([id])).get(id)
}

async function withProfiles<T extends TalkEntry>(entries: T[]) {
  if (!entries.length) return entries
  const profiles = await loadTalkProfiles([...new Set(entries.map(entry => entry.author_id))])
  return entries.map(entry => ({ ...entry, profile: profiles.get(entry.author_id) }))
}

export async function saveTalkProfile(userId: string, handle: string, photo?: File | null): Promise<TalkProfile> {
  if (!handlePattern.test(handle)) throw new Error('Invalid Talk handle')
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

export async function loadTalkPosts(before?: number) {
  let query = client().from(POSTS).select('id,author_id,body,created_at,image_path')
  if (before !== undefined) query = query.lt('id', before)
  const { data, error } = await query.order('id', { ascending: false }).limit(TALK_PAGE_SIZE)
  if (error) throw error
  return withProfiles(data as TalkPost[])
}

export async function loadTalkComments(postId: number, before?: number) {
  let query = client().from(COMMENTS).select('id,author_id,body,created_at').eq('post_id', postId)
  if (before !== undefined) query = query.lt('id', before)
  const { data, error } = await query.order('id', { ascending: false }).limit(TALK_PAGE_SIZE)
  if (error) throw error
  return withProfiles(data as TalkComment[])
}

export async function addTalkPost(userId: string, text: string, photo?: File) {
  const body = text.normalize('NFC').trim()
  if (talkLength(body) > POST_LIMIT || (!body && !photo)) throw new Error('Invalid post')
  const db = client()
  const photos = db.storage.from(PHOTOS)
  let image_path: string | null = null
  if (photo) {
    if (validateTalkPhoto(photo)) throw new Error('Invalid photo')
    image_path = userId + '/' + crypto.randomUUID() + '.' + extensions.get(photo.type)
    const { error } = await photos.upload(image_path, photo)
    if (error) throw error
  }
  const { data, error } = await db.from(POSTS).insert({ body, image_path })
    .select('id,author_id,body,created_at,image_path').single()
  if (error) {
    // Storage RLS protects an attachment if the insert succeeded but its response was lost.
    if (image_path) await photos.remove([image_path]).catch(() => {})
    throw error
  }
  return data as TalkPost
}

export async function addTalkComment(postId: number, text: string) {
  const body = text.normalize('NFC').trim()
  if (!body || talkLength(body) > COMMENT_LIMIT) throw new Error('Invalid comment')
  const { data, error } = await client().from(COMMENTS).insert({ body, post_id: postId })
    .select('id,author_id,body,created_at').single()
  if (error) throw error
  return data as TalkComment
}

export async function downloadTalkPhoto(path: string) {
  const { data, error } = await client().storage.from(PHOTOS).download(path)
  if (error) throw error
  return data
}

export async function downloadTalkAvatar(path: string) {
  const { data, error } = await client().storage.from(AVATARS).download(path)
  if (error) throw error
  return data
}
