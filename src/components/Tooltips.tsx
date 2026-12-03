import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export default function Tooltips() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const text = anchor?.dataset.tooltip

  useEffect(() => {
    const find = (target: EventTarget | null) => target instanceof Element
      ? target.closest<HTMLElement>('[data-tooltip]')
      : null
    const enter = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const next = find(event.target)
      if (next !== find(event.relatedTarget)) setAnchor(next)
    }
    const leave = (event: PointerEvent) => {
      const previous = find(event.target)
      if (previous && previous !== find(event.relatedTarget)) {
        setAnchor((current) => current === previous ? null : current)
      }
    }
    const focus = (event: FocusEvent) => {
      const next = find(event.target)
      if (next?.matches(':focus-visible')) setAnchor(next)
    }
    const close = () => setAnchor(null)
    document.addEventListener('pointerover', enter)
    document.addEventListener('pointerout', leave)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', close)
    document.addEventListener('pointerdown', close, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerover', enter)
      document.removeEventListener('pointerout', leave)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', close)
      document.removeEventListener('pointerdown', close, true)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [])

  useLayoutEffect(() => {
    const tooltip = ref.current
    if (!anchor || !tooltip) return
    const rect = anchor.getBoundingClientRect()
    const { width, height } = tooltip.getBoundingClientRect()
    const beside = Boolean(anchor.closest('.draw-bar'))
    const x = beside ? rect.right + 8 : rect.left + (rect.width - width) / 2
    const y = beside ? rect.top + (rect.height - height) / 2
      : rect.bottom + height + 8 <= window.innerHeight ? rect.bottom + 8 : rect.top - height - 8
    tooltip.style.left = `${Math.max(6, Math.min(x, window.innerWidth - width - 6))}px`
    tooltip.style.top = `${Math.max(6, Math.min(y, window.innerHeight - height - 6))}px`
  }, [anchor, text])

  return text ? createPortal(
    <div className="tool-tooltip" ref={ref} role="tooltip">{text}</div>,
    document.body,
  ) : null
}
