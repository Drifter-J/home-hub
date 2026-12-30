import { Calendar, CircleCheck, CreditCard, Ellipsis, House } from 'lucide-react'
import { useEffect } from 'react'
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
  { path: '', label: 'Home', Icon: House },
  { path: 'calendar', label: 'Calendar', Icon: Calendar },
  { path: 'todos', label: 'To-dos', Icon: CircleCheck },
  { path: 'money', label: 'Money', Icon: CreditCard },
  { path: 'more', label: 'More', Icon: Ellipsis },
]

function WhoAreYou() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6">
      <h1 className="text-3xl font-bold tracking-tight">Who is using this phone?</h1>
      <p className="text-muted-foreground">
        This decides whose to-dos and money you see first. You can change it in Settings.
      </p>
      {PEOPLE.map((person) => (
        <Button key={person} className={ownerBg[person]} onClick={() => setMe(person)}>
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
  // The one place the accent is set. It goes on the page itself, not on an element of ours,
  // because sheets are drawn outside the app's own element and need it too.
  useEffect(() => {
    if (!me) return
    document.documentElement.dataset.me = me
    return () => {
      delete document.documentElement.dataset.me
    }
  }, [me])
  if (!me && auth.status === 'ready')
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6">
        <h1 className="text-3xl font-bold tracking-tight">This is the wall’s account</h1>
        <p className="text-muted-foreground">
          It can only show the wall screen. Sign in with your own account to use the app.
        </p>
        <a href="/wall" className={buttonVariants()}>
          Open the wall
        </a>
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </main>
    )
  if (!me) return <WhoAreYou />
  const current = TABS.some((t) => t.path === tab) ? tab : ''

  return (
    <Toasts>
      <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
        <ErrorBoundary
          key={current}
          fallback={
            <p className="py-10 text-muted-foreground">This screen hit a problem. It will try again in a minute.</p>
          }
        >
          {current === '' && <HomeScreen me={me} />}
          {current === 'calendar' && <CalendarScreen me={me} />}
          {current === 'todos' && <TodosScreen sub={sub} me={me} />}
          {current === 'money' && <MoneyScreen me={me} />}
          {current === 'more' && <MoreScreen me={me} />}
        </ErrorBoundary>
      </main>
      <nav
        aria-label="Main"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md px-4"
      >
        <ul className="pointer-events-auto flex h-16 items-center rounded-full border border-border-strong bg-popover px-1.5 shadow-float">
          {TABS.map(({ path, label, Icon }) => (
            <li key={path} className="min-w-0 flex-1">
              <a
                href={`#/${path}`}
                aria-current={path === current ? 'page' : undefined}
                className={cn(
                  'flex h-13 flex-col items-center justify-center gap-0.5 rounded-full text-tab font-medium text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-60',
                  path === current && 'bg-secondary font-bold text-me',
                )}
              >
                <Icon aria-hidden="true" className="size-5.5" />
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </Toasts>
  )
}
