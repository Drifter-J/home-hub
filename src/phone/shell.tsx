import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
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
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md px-4"
      >
        {message && (
          <div
            key={message.id}
            className="pointer-events-auto flex min-h-13 animate-in items-center justify-between gap-3 rounded-3xl border border-border-strong bg-card py-1 pr-1 pl-4 shadow-float duration-200 fade-in slide-in-from-bottom-2 motion-reduce:animate-none"
          >
            <span>{message.text}</span>
            {message.undo && (
              <Button
                variant="quiet"
                onClick={() => {
                  message.undo?.()
                  setMessage(null)
                }}
              >
                Undo
              </Button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  )
}
