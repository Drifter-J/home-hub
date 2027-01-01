import { CloudAlert, CloudCheck, CloudUpload, Smartphone, Trash2 } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { USUAL_WALL_TIMES } from '@/shared/data/parse'
import { setMe, signOut, useAuth, useHub, useSync } from '@/shared/data/store'
import type { OnPeriod } from '@/shared/data/types'
import { PEOPLE, ownerName, type Person } from '@/shared/people'
import { saveSettings } from '../actions'
import { ButtonRow, Card, CardHeader, CardStack, ScreenTitle, Segmented } from '../parts'
import { TimeField } from '../pickers/TimeField'
import { useSay } from '../route'
import { NEW_WALL_TIME, WAKE_CHOICES, savingWords, signOutWords, type Saving } from '../settings'
import { ownerBg } from '../styles'
import { withKeys } from '../wallTimes'
import { GoogleCalendar } from './GoogleCalendar'
import { YourData } from './YourData'

const detailClass = 'text-label text-ink-quiet'

/** Whose phone this is. Signed in to one person's account, it says who and offers the way out. */
function Account({ me, waiting }: { me: Person; waiting: number }) {
  return (
    <Card aria-label="Account" className="flex flex-wrap items-center gap-3">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-11 shrink-0 place-content-center rounded-full text-base font-bold text-page',
          ownerBg[me],
        )}
      >
        {ownerName[me].charAt(0)}
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="font-semibold">{ownerName[me]}</p>
        <p className={detailClass}>Signed in on this phone</p>
      </div>
      {/* The long wording takes a row of its own. */}
      <div className={cn('grid', waiting > 0 && 'w-full')}>
        <Button variant="secondary" onClick={() => void signOut()}>
          {signOutWords(waiting)}
        </Button>
      </div>
    </Card>
  )
}

/** When the wall is on. `children` are its other settings, under the times. */
function WallTimes({
  times,
  onChange,
  children,
}: {
  times: OnPeriod[]
  onChange: (times: OnPeriod[]) => void
  children: ReactNode
}) {
  const edit = (index: number, change: Partial<OnPeriod>) =>
    onChange(times.map((period, i) => (i === index ? { ...period, ...change } : period)))

  return (
    <Card aria-label="Wall screen">
      <CardHeader
        title="Wall screen"
        detail="On at these times. Off the rest of the day, until someone touches the Samsung."
      />
      {times.length === 0 ? (
        <p className="text-summary text-ink-quiet">No times set, so the wall stays off until someone wakes it.</p>
      ) : (
        <ul>
          {withKeys(times).map(({ period, key }, index) => (
            <li key={key} className="flex h-14 items-center gap-3 border-b border-edge last:border-b-0">
              <TimeField label="From" value={period.from} onChange={(from) => edit(index, { from })} />
              <span className={detailClass}>to</span>
              <TimeField label="Until" value={period.to} onChange={(to) => edit(index, { to })} />
              <Button
                variant="tertiary"
                size="icon"
                aria-label="Remove this time"
                className="ml-auto text-ink-quiet"
                onClick={() => onChange(times.filter((_, i) => i !== index))}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {times.some((period) => period.to <= period.from) && (
        <p className={detailClass}>An end needs to be after its start, or that time is ignored.</p>
      )}
      <ButtonRow chips>
        <Button variant="secondary" onClick={() => onChange(USUAL_WALL_TIMES)}>
          Reset
        </Button>
        <Button variant="tertiary" onClick={() => onChange([...times, NEW_WALL_TIME])}>
          Add time
        </Button>
      </ButtonRow>
      {children}
    </Card>
  )
}

/** A picture for each state, so it is never told by colour alone. */
const SAVING_ICON = { device: Smartphone, saved: CloudCheck, waiting: CloudUpload, undone: CloudAlert }

function SavingCard({ kind, headline, detail }: Saving) {
  const Icon = SAVING_ICON[kind]
  return (
    <Card aria-label="Saving" className="flex items-center gap-3">
      <Icon aria-hidden="true" className="size-6 shrink-0 text-accent" />
      <div className="grid min-w-0 flex-1 gap-1" aria-live="polite">
        <p className="font-semibold">{headline}</p>
        <p className={detailClass}>{detail}</p>
      </div>
    </Card>
  )
}

export function MoreScreen({ me }: { me: Person }) {
  const say = useSay()
  const settings = useHub((d) => d.settings)
  const auth = useAuth()
  const sync = useSync()
  const shared = auth.status !== 'local'
  /* Most saves are over in a blink. Showing one would make the cards change size and move what is being tapped, so
     a change is only shown as waiting once it is held up, or if it was already waiting when the screen opened. */
  const [waitingSinceOpened, setWaitingSinceOpened] = useState(sync.waiting > 0)
  if (waitingSinceOpened && sync.waiting === 0) setWaitingSinceOpened(false)
  const waiting = sync.heldUp || waitingSinceOpened ? sync.waiting : 0

  return (
    <>
      <ScreenTitle summary="This phone and the wall">Settings</ScreenTitle>
      <CardStack>
        {shared ? (
          <Account me={me} waiting={waiting} />
        ) : (
          <Card aria-label="Account">
            <Segmented
              label="Who is using this phone"
              value={me}
              onChange={(person: Person) => setMe(person)}
              choices={PEOPLE.map((value) => ({ value, label: ownerName[value], owner: value }))}
            />
          </Card>
        )}
        <WallTimes times={settings.wallTimes} onChange={(wallTimes) => saveSettings({ ...settings, wallTimes }, say)}>
          <Segmented
            label="When someone wakes it, stay on for"
            value={String(settings.wakeMinutes)}
            onChange={(value) => saveSettings({ ...settings, wakeMinutes: Number(value) }, say)}
            choices={WAKE_CHOICES.map((minutes) => ({ value: String(minutes), label: `${minutes} min` }))}
          />
        </WallTimes>
        {shared && <GoogleCalendar />}
        <SavingCard {...savingWords(shared, { waiting, problem: sync.problem }, me)} />
        <YourData me={me} shared={shared} />
        <a href="/wall?on=always" className={buttonVariants({ variant: 'quiet' })}>
          Open the wall on this device
        </a>
      </CardStack>
    </>
  )
}
