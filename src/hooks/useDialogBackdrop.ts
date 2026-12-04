import { useRef, type MouseEvent } from 'react'

function isBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
}

export function useDialogBackdrop(onClose?: () => void) {
  const startedOutside = useRef(false)
  return {
    onPointerDown: (event: MouseEvent<HTMLDialogElement>) => {
      startedOutside.current = isBackdrop(event)
    },
    onPointerCancel: () => { startedOutside.current = false },
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (startedOutside.current && isBackdrop(event)) onClose?.()
      startedOutside.current = false
    },
  }
}
