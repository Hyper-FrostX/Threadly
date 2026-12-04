import { X } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef } from 'react'

export default function Modal({ title, children, onClose, initialFocus = 'input:not([type=file]), select, textarea' }) {
  const dialog = useRef(null)
  const titleId = useId()
  const close = useEffectEvent(onClose)

  useEffect(() => {
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    const panel = dialog.current
    const focusable = () => [...panel.querySelectorAll(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]',
    )].filter((element) => element.getClientRects().length > 0)
    function keyDown(event) {
      if (event.defaultPrevented) return
      if (event.key === 'Escape') close()
      if (event.key !== 'Tab') return
      const controls = focusable()
      const first = controls[0]
      const last = controls.at(-1)
      if (!first || !panel.contains(document.activeElement) || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target?.focus()
      }
    }
    document.addEventListener('keydown', keyDown)
    document.body.style.overflow = 'hidden'
    const field = panel.querySelector(initialFocus)
    if (field) field.focus()
    else panel.focus()
    return () => {
      document.removeEventListener('keydown', keyDown)
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [initialFocus])

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto px-4 py-10 sm:py-16">
      <button type="button" tabIndex={-1} aria-label="Dismiss dialog" className="fixed inset-0 dialog-backdrop" onClick={onClose} />
      <div ref={dialog} role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby={titleId}
        className="relative z-10 w-full max-w-lg dialog-panel border border-line bg-surface p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-background hover:text-ink" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
