import { useEffect } from 'react'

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
    <main
      role="alert"
      className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-[max(1.5rem,env(safe-area-inset-left))] pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-foreground"
    >
      <div className="flex max-w-sm flex-col gap-2">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="text-lg text-muted-foreground">
          Nothing you saved is lost. The app will load again by itself in 30 seconds.
        </p>
      </div>
      <button
        type="button"
        onClick={() => location.reload()}
        className="min-h-11 rounded-lg bg-primary px-6 text-lg font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:opacity-80"
      >
        Load again now
      </button>
    </main>
  )
}
