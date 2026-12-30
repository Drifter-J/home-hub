import type { ReactNode } from 'react'
import { BrandMark } from './BrandMark'

/** The app's name, for the mark where it stands alone and for the sign-in page's title. */
export const APP_NAME = 'Home hub'

/**
 * A page shown before, or instead of, the app itself: sign-in, first-time setup, choosing who is using
 * the phone, and the error page. The mark, a title, a line or two, then what can be done.
 * Plain elements only, so the wall and the error page can use it.
 */
export function FrontPage({
  title,
  wordmark = false,
  alert = false,
  intro,
  children,
}: {
  title: string
  /** The title is the app's name, drawn at the wordmark's size. The mark beside it is then decoration. */
  wordmark?: boolean
  /** Read the page out as soon as it appears. */
  alert?: boolean
  /** The line or two under the title. */
  intro: ReactNode
  children: ReactNode
}) {
  return (
    <main
      role={alert ? 'alert' : undefined}
      className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-7 bg-background pt-[max(1.75rem,env(safe-area-inset-top))] pr-[max(1.5rem,env(safe-area-inset-right))] pb-[max(4rem,env(safe-area-inset-bottom))] pl-[max(1.5rem,env(safe-area-inset-left))] text-foreground"
    >
      <div className="grid gap-4.5">
        <BrandMark label={wordmark ? undefined : APP_NAME} />
        <div className="grid gap-2">
          <h1 className={wordmark ? 'text-wordmark font-bold' : 'text-title font-bold'}>{title}</h1>
          <div className="grid gap-2 text-base text-muted-foreground">{intro}</div>
        </div>
      </div>
      <div className="grid gap-3.5">{children}</div>
    </main>
  )
}
