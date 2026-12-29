import { lazy, Suspense, type ReactNode } from 'react'
import { useAuth } from '@/shared/data/store'

/* Rarely needed, and its buttons and form would otherwise be in the wall's first download. */
const SignIn = lazy(() => import('./SignIn'))

/**
 * Shows sign-in and first-time setup when they are needed, and `children` once the account is ready.
 * In the offline-only version it shows `children` straight away.
 */
export function SignedIn({ as, children }: { as: 'phone' | 'wall'; children: ReactNode }) {
  const auth = useAuth()
  if (auth.status === 'local' || auth.status === 'ready') return children
  if (auth.status === 'loading') return null
  return (
    <Suspense fallback={null}>
      <SignIn auth={auth} as={as} />
    </Suspense>
  )
}
