import type { ReactNode } from 'react'
import { ErrorBoundary } from './ErrorBoundary'
import { ErrorFallback } from './ErrorFallback'

/**
 * Wraps the whole app, phone and wall alike. If anything inside fails while drawing, including a part
 * of the app that couldn't be downloaded, the error page takes over instead of a blank screen. Smaller
 * parts, such as each wall block, have their own boundary inside this one.
 */
export function ErrorGuard({ children }: { children: ReactNode }) {
  return <ErrorBoundary fallback={<ErrorFallback />}>{children}</ErrorBoundary>
}
