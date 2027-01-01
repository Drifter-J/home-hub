import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { UNDONE, useSync } from '@/shared/data/store'
import { ToastContext, type Say, type Told } from './route'

interface Message {
  id: number
  text: string
  told: Told
  undo?: () => void
}
const SHOW_MS = 5000

/**
 * The bar that says what just happened, with Undo when it can be taken back.
 *
 * Its 16px corners follow the 12px ones of the Undo button, which sits 4px inside it.
 * Its mark tells the two kinds apart: a tick in the accent, or a warning mark in `failed`.
 */
const toastMark = { done: Check, failed: CircleAlert }
const toastMarkColour = { done: 'text-accent', failed: 'text-failed' }

export function Toast({ text, told = 'done', onUndo }: { text: string; told?: Told; onUndo?: () => void }) {
  const Mark = toastMark[told]
  return (
    <div className="pointer-events-auto flex min-h-13 animate-in items-center gap-3 rounded-xl glass py-1 pr-1 pl-4 shadow-float duration-200 fade-in slide-in-from-bottom-2 motion-reduce:animate-none">
      <Mark aria-hidden="true" className={cn('size-5 shrink-0', toastMarkColour[told])} />
      <span className="flex-1 py-2">{text}</span>
      {onUndo && (
        <Button variant="quiet" onClick={onUndo}>
          Undo
        </Button>
      )}
    </div>
  )
}

export function Toasts({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null)
  const count = useRef(0)

  /* A change the database refused is undone on screen a moment later, wherever the person is by then. Each one
     is said once, worked out while drawing and not in an effect. */
  const refused = useSync().refused
  const [heard, setHeard] = useState(refused)
  if (refused !== heard) {
    setHeard(refused)
    setMessage({ id: -refused, text: UNDONE, told: 'failed' })
  }

  const say = useCallback<Say>((text, how) => {
    count.current += 1
    setMessage(
      how === 'failed'
        ? { id: count.current, text, told: 'failed' }
        : { id: count.current, text, told: 'done', undo: how },
    )
  }, [])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), SHOW_MS)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <ToastContext value={say}>
      {children}
      {/* Above the tab bar, and over everything. A sheet rises from the bottom and covers that place, so while one
          is open the message sits at the top instead, in the room `BottomSheet` keeps free: it never lies over a
          field, and a tap meant for the sheet never lands on Undo. CSS moves it, so no state follows the sheets. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md px-4 sheet-open:top-[max(0.5rem,env(safe-area-inset-top))] sheet-open:bottom-auto"
      >
        {message && (
          <Toast
            key={message.id}
            text={message.text}
            told={message.told}
            onUndo={
              message.undo &&
              (() => {
                /* First, so a message that it couldn't be undone isn't taken away with this one. */
                setMessage(null)
                message.undo?.()
              })
            }
          />
        )}
      </div>
    </ToastContext>
  )
}
