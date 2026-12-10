import { useEffect, useState } from 'react'
import { downloadTalkAvatar } from '../lib/talk'
import TalkImageViewer from './TalkImageViewer'

export default function TalkAvatar({ path, fallback, preview, expandable }: {
  path?: string | null
  fallback: string
  preview?: string
  expandable?: boolean
}) {
  const [photo, setPhoto] = useState<{ path: string; url: string }>()
  const [expanded, setExpanded] = useState(false)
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
  const image = source ? <img src={source} alt="" onError={() => setPhoto(undefined)} /> : fallback
  if (!expandable || !source) return <span className="talk-avatar" aria-hidden="true">{image}</span>

  return <>
    <button type="button" className="talk-avatar talk-avatar-open" aria-label="프로필 사진 크게 보기"
      aria-haspopup="dialog" onClick={() => setExpanded(true)}>{image}</button>
    {expanded && <TalkImageViewer title="프로필 사진" src={source} onClose={() => setExpanded(false)} />}
  </>
}
