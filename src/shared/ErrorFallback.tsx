import { useEffect } from 'react'
import { FrontPage } from './FrontPage'

/* Long enough to read, short enough that the wall, with nobody near it, is back within a minute. */
const RELOAD_AFTER_MS = 30_000

/**
 * The whole page, shown when the app itself broke. Saved data and changes waiting to send are kept on
 * the device, so loading the page again is safe. Plain elements only, so the wall can show it too.
 */
export function ErrorFallback() {
  useEffect(() => {
    const timer = setTimeout(() => location.reload(), RELOAD_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <FrontPage
      alert
      title="Something went wrong"
      intro={<p>Nothing you saved is lost. The app will load again by itself in 30 seconds.</p>}
    >
      {/* The primary tier, written out: the error page must not depend on a part that could be what broke. */}
      <button
        type="button"
        onClick={() => location.reload()}
        className="h-13 rounded-xl bg-me px-5 text-base font-bold text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-80"
      >
        Load again now
      </button>
    </FrontPage>
  )
}
