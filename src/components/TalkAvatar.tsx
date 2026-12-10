import { useEffect, useState } from 'react'
import { downloadTalkAvatar } from '../lib/talk'

export default function TalkAvatar({ path, fallback, preview }: { path?: string | null; fallback: string; preview?: string }) {
  const [photo, setPhoto] = useState<{ path: string; url: string }>()
  useEffect(() => {
    if (!path || preview) return
    let active = true
    let url: string | undefined
    void downloadTalkAvatar(path).then(blob => {
      if (active) {
        url = URL.createObjectURL(blob)
        setPhoto({ path, url })
      }
    }).catch(() => {})
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [path, preview])

  const source = preview ?? (photo?.path === path ? photo?.url : undefined)
  return <span className="talk-avatar" aria-hidden="true">
    {source ? <img src={source} alt="" onError={() => setPhoto(undefined)} /> : fallback}
  </span>
}
