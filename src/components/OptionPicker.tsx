import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import './optionPicker.css'

interface Props<Value extends string> {
  label: string
  value: Value
  options: readonly { id: Value; label: string }[]
  onChange: (value: Value) => void
  children: ReactNode
  className: string
}

export default function OptionPicker<Value extends string>({ label, value, options, onChange, children, className }: Props<Value>) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrapper = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  return (
    <div ref={wrapper} className={`option-picker ${className}`} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={(event) => {
      if (event.key !== 'Escape' || !open) return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
    }}>
      <button type="button" ref={trigger} className="option-picker-trigger" aria-expanded={open} aria-controls={id}
        aria-label={`${label}, 현재 ${options.find(option => option.id === value)?.label ?? value}`}
        onClick={() => setOpen(wasOpen => !wasOpen)}>
        {children}
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="m2.5 4.5 3.5 3 3.5-3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div id={id} className="option-picker-panel" role="group" aria-label={label} hidden={!open}>
        {options.map(option => <button type="button" key={option.id} aria-pressed={option.id === value} onClick={() => {
          onChange(option.id)
          setOpen(false)
          trigger.current?.focus()
        }}>{option.label}</button>)}
      </div>
    </div>
  )
}
