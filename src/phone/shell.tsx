import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToastContext, type Say } from './route'

interface Message {
  id: number
  text: string
  undo?: () => void
}
const SHOW_MS = 5000

export function Toasts({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null)
  const count = useRef(0)

  const say = useCallback<Say>((text, undo) => {
    count.current += 1
    setMessage({ id: count.current, text, undo })
  }, [])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), SHOW_MS)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <ToastContext value={say}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md px-4"
      >
        {message && (
          <div className="pointer-events-auto flex min-h-12 items-center justify-between gap-3 rounded-xl bg-primary py-1 pr-1 pl-4 text-primary-foreground shadow-lg">
            <span>{message.text}</span>
            {message.undo && (
              <button
                type="button"
                className="min-h-11 px-3 font-bold active:opacity-60"
                onClick={() => {
                  message.undo?.()
                  setMessage(null)
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  )
}
