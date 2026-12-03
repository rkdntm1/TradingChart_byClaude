import { useEffect, useRef, type ReactNode } from 'react'

export default function AnalysisDialog({ title, onClose, children }: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className="analysis-dialog" aria-label={title}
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
