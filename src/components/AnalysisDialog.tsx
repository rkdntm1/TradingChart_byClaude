import { useEffect, useRef, type ReactNode } from 'react'
import { useDialogBackdrop } from '../hooks/useDialogBackdrop'

export default function AnalysisDialog({ title, onClose, children, className = '', closeText = '닫기' }: {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
  closeText?: string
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
        <button className={closeText === '×' ? 'tb-btn popup-close' : 'tb-btn'}
          type="button" aria-label="닫기" onClick={onClose}>{closeText}</button>
      </div>
      {children}
    </dialog>
  )
}
