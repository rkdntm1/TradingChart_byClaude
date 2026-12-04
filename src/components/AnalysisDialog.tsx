import { useEffect, useRef, type ReactNode } from 'react'
import { useDialogBackdrop } from '../hooks/useDialogBackdrop'

export default function AnalysisDialog({ title, onClose, children, className = '' }: {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const backdrop = useDialogBackdrop(onClose)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className={`analysis-dialog ${className}`} aria-label={title} {...backdrop}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onKeyDown={(event) => event.stopPropagation()}>
      <div className="analysis-heading">
        <h2>{title}</h2>
        <button className="tb-btn" type="button" onClick={onClose}>닫기</button>
      </div>
      {children}
    </dialog>
  )
}
