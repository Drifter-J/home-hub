import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { setMe, signOut, useAuth, useMe } from '@/shared/data/store'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { PEOPLE, ownerName } from '@/shared/people'
import { ownerBg } from './styles'
import { CalendarScreen } from './screens/CalendarScreen'
import { HomeScreen } from './screens/HomeScreen'
import { MoneyScreen } from './screens/MoneyScreen'
import { MoreScreen } from './screens/MoreScreen'
import { TodosScreen } from './screens/TodosScreen'
import { useRoute } from './route'
import { Toasts } from './shell'

const TABS = [
  { path: '', label: 'Home' },
  { path: 'calendar', label: 'Calendar' },
  { path: 'todos', label: 'To-dos' },
  { path: 'money', label: 'Money' },
  { path: 'more', label: 'More' },
]

function WhoAreYou() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6">
      <h1 className="text-3xl font-bold tracking-tight">Who is using this phone?</h1>
      <p className="text-muted-foreground">
        This decides whose to-dos and money you see first. You can change it in Settings.
      </p>
      {PEOPLE.map((person) => (
        <Button key={person} size="touch" className={cn('h-14 text-lg', ownerBg[person])} onClick={() => setMe(person)}>
          {ownerName[person]}
        </Button>
      ))}
    </main>
  )
}

export default function PhoneApp() {
  const me = useMe()
  const [tab = '', sub] = useRoute()
  const auth = useAuth()
  if (!me && auth.status === 'ready')
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6">
        <h1 className="text-3xl font-bold tracking-tight">This is the wall’s account</h1>
        <p className="text-muted-foreground">
          It can only show the wall screen. Sign in with your own account to use the app.
        </p>
        <a href="/wall" className={buttonVariants({ size: 'touch' })}>
          Open the wall
        </a>
        <Button variant="outline" size="touch" onClick={() => void signOut()}>
          Sign out
        </Button>
      </main>
    )
  if (!me) return <WhoAreYou />
  const current = TABS.some((t) => t.path === tab) ? tab : ''

  return (
    <Toasts>
      <main className="mx-auto min-h-dvh max-w-md px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
        <ErrorBoundary
          key={current}
          fallback={
            <p className="py-10 text-muted-foreground">This screen hit a problem. It will try again in a minute.</p>
          }
        >
          {current === '' && <HomeScreen />}
          {current === 'calendar' && <CalendarScreen me={me} />}
          {current === 'todos' && <TodosScreen sub={sub} />}
          {current === 'money' && <MoneyScreen me={me} />}
          {current === 'more' && <MoreScreen me={me} />}
        </ErrorBoundary>
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {TABS.map((t) => (
            <li key={t.path}>
              <a
                href={`#/${t.path}`}
                aria-current={t.path === current ? 'page' : undefined}
                className={cn(
                  'grid min-h-14 place-content-center text-sm text-muted-foreground active:opacity-60',
                  t.path === current && 'font-bold text-foreground',
                )}
              >
                {t.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </Toasts>
  )
}
