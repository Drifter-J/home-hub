import { lazy, Suspense } from 'react'

const WallTest = lazy(() => import('./wall/WallTest'))
const PhoneApp = lazy(() => import('./phone/PhoneApp'))

/** The wall and the phones load separately, so the old Samsung never downloads the phone app. */
export default function App() {
  const isWall = location.pathname.replace(/\/$/, '') === '/wall'
  return <Suspense fallback={null}>{isWall ? <WallTest /> : <PhoneApp />}</Suspense>
}
