import { lazy, Suspense } from 'react'
import { SignedIn } from '@/shared/SignedIn'

const isWall = location.pathname.replace(/\/$/, '') === '/wall'

/** The wall and the phones load separately, so the old Samsung never downloads the phone app. */
const load = isWall ? () => import('./wall/WallTest') : () => import('./phone/PhoneApp')

/* The download starts with the page, not after sign-in is checked. If it fails, it is tried again when needed. */
const early = load()
early.catch(() => {})
const Screen = lazy(() => early.catch(load))

export default function App() {
  return (
    <SignedIn as={isWall ? 'wall' : 'phone'}>
      <Suspense fallback={null}>
        <Screen />
      </Suspense>
    </SignedIn>
  )
}
