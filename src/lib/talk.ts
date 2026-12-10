import { supabase } from './supabase'

const POSTS = 'chartview_talk_posts'
const COMMENTS = 'chartview_talk_comments'
const PHOTOS = 'chartview-talk'
export const POST_LIMIT = 100
export const COMMENT_LIMIT = 500
export const TALK_PAGE_SIZE = 12
const PHOTO_LIMIT = 5 * 1024 * 1024
const extensions = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif'],
])
export const TALK_PHOTO_TYPES = [...extensions.keys()].join(',')

type TalkEntry = { id: number; author_id: string; body: string; created_at: string }
export type TalkPost = TalkEntry & { image_path: string | null }
export type TalkComment = TalkEntry

function client() {
  if (!supabase) throw new Error('Talk is unavailable')
  return supabase
}

export function talkLength(value: string) {
  return [...value.normalize('NFC').trim()].length
}

export function validateTalkPhoto(file: File) {
  if (!extensions.has(file.type)) return 'JPG, PNG, WebP 또는 GIF 사진을 선택해 주세요.'
  if (file.size === 0 || file.size > PHOTO_LIMIT) return '사진은 5MB 이하로 올릴 수 있습니다.'
}

export async function loadTalkPosts(before?: number) {
  let query = client().from(POSTS).select('id,author_id,body,created_at,image_path')
  if (before !== undefined) query = query.lt('id', before)
  const { data, error } = await query.order('id', { ascending: false }).limit(TALK_PAGE_SIZE)
  if (error) throw error
  return data as TalkPost[]
}

export async function loadTalkComments(postId: number, before?: number) {
  let query = client().from(COMMENTS).select('id,author_id,body,created_at').eq('post_id', postId)
  if (before !== undefined) query = query.lt('id', before)
  const { data, error } = await query.order('id', { ascending: false }).limit(TALK_PAGE_SIZE)
  if (error) throw error
  return data as TalkComment[]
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
