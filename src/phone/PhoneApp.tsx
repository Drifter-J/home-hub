import { Calendar, CircleCheck, CreditCard, Ellipsis, House } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { setMe, signOut, useAuth, useMe } from '@/shared/data/store'
import { lateCount } from '@/shared/data/todos'
import { useTodos } from '@/shared/data/useTodos'
import { isoDate } from '@/shared/dates'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { FrontPage } from '@/shared/FrontPage'
import { PEOPLE, ownerName, personNumber, type Person } from '@/shared/people'
import { useNow } from '@/shared/useNow'
import { ownerBg } from './styles'
import { CalendarScreen } from './screens/CalendarScreen'
import { HomeScreen } from './screens/HomeScreen'
import { MoneyScreen } from './screens/MoneyScreen'
import { MoreScreen } from './screens/MoreScreen'
import { TodosScreen } from './screens/TodosScreen'
import { groupInAddress, moneyAddress, useRoute } from './route'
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
    <FrontPage
      title="Who is using this phone?"
      intro={<p>This decides whose to-dos and money you see first. You can change it in Settings.</p>}
    >
      {/* A choice between people, so each button is its person's colour. */}
      {PEOPLE.map((person) => (
        <Button key={person} className={ownerBg[person]} onClick={() => setMe(person)}>
          {ownerName[person]}
        </Button>
      ))}
    </FrontPage>
  )
}

/**
 * The tabs, over the bottom of every screen. To-dos carries a count of your own that are late, so they are noticed
 * wherever you are. It goes when none are.
 */
function TabBar({ me, current, moneyGroup }: { me: Person; current: string; moneyGroup: string | undefined }) {
  const today = isoDate(useNow())
  const late = lateCount(useTodos(), me, today)
  return (
    <nav
      aria-label="Main"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md px-4"
    >
      <ul className="pointer-events-auto flex h-16 items-center rounded-full glass px-2 shadow-float">
        {TABS.map(({ path, label, Icon }) => {
          const count = path === 'todos' ? late : 0
          return (
            <li key={path} className="min-w-0 flex-1">
              <a
                href={path === 'money' ? moneyAddress(moneyGroup) : `#/${path}`}
                aria-current={path === current ? 'page' : undefined}
                aria-label={count > 0 ? `${label}, ${count} late` : undefined}
                className={cn(
                  'flex h-13 flex-col items-center justify-center gap-1 rounded-full text-tab font-medium text-ink focus-ring active:opacity-60',
                  path === current && 'bg-glass-fill font-bold text-accent',
                )}
              >
                <span className="relative">
                  <Icon aria-hidden="true" className="size-5.5" />
                  {count > 0 && (
                    <span className="absolute -top-1 left-4 min-w-4 rounded-md bg-accent px-1 text-center text-badge font-bold text-page tabular-nums">
                      {count}
                    </span>
                  )}
                </span>
                {label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export default function PhoneApp() {
  const me = useMe()
  const [tab = ''] = useRoute()
  const current = TABS.some((t) => t.path === tab) ? tab : ''
  /* Kept here so a look at another tab doesn't put Money back on Home. Opening the app does, unless its address names a group. */
  const [moneyGroup, setMoneyGroup] = useState(groupInAddress)
  const auth = useAuth()
  // The one place the accent is set. It goes on the page itself, not on an element of ours,
  // because sheets are drawn outside the app's own element and need it too.
  useEffect(() => {
    if (!me) return
    document.documentElement.dataset.person = String(personNumber[me])
    return () => {
      delete document.documentElement.dataset.person
    }
  }, [me])
  /* While Money is on screen the address names its group, so refreshing the page stays in it. The address is replaced,
     not added to, so Back still goes to the tab before. */
  useEffect(() => {
    if (current === 'money') history.replaceState(history.state, '', moneyAddress(moneyGroup))
  }, [current, moneyGroup])
  if (!me && auth.status === 'ready')
    return (
      <FrontPage
        title="This is the wall’s account"
        intro={<p>It can only show the wall screen. Sign in with your own account to use the app.</p>}
      >
        <a href="/wall" className={buttonVariants()}>
          Open the wall
        </a>
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </FrontPage>
    )
  if (!me) return <WhoAreYou />

  return (
    <Toasts>
      <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
        <ErrorBoundary
          key={current}
          fallback={<p className="py-10 text-ink-quiet">This screen hit a problem. It will try again in a minute.</p>}
        >
          {current === '' && <HomeScreen me={me} />}
          {current === 'calendar' && <CalendarScreen me={me} />}
          {current === 'todos' && <TodosScreen me={me} />}
          {current === 'money' && <MoneyScreen me={me} groupId={moneyGroup} onGroup={setMoneyGroup} />}
          {current === 'more' && <MoreScreen me={me} />}
        </ErrorBoundary>
      </main>
      <TabBar me={me} current={current} moneyGroup={moneyGroup} />
    </Toasts>
  )
}
