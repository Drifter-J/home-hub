import { CloudAlert, CloudCheck, CloudUpload, Smartphone, X } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { USUAL_WALL_TIMES } from '@/shared/data/parse'
import { setMe, signOut, useAuth, useHub, useSync } from '@/shared/data/store'
import type { OnPeriod } from '@/shared/data/types'
import { PEOPLE, ownerName, type Person } from '@/shared/people'
import { saveSettings } from '../actions'
import { Card, CardHeading, ScreenTitle, Segmented } from '../parts'
import { TimeField } from '../pickers/TimeField'
import { useSay } from '../route'
import { NEW_WALL_TIME, WAKE_CHOICES, savingWords, signOutWords, type Saving } from '../settings'
import { ownerBg } from '../styles'
import { withKeys } from '../wallTimes'
import { GoogleCalendar } from './GoogleCalendar'

const detailClass = 'text-label text-muted-foreground'

/** Whose phone this is. Signed in to one person's account, it says who and offers the way out. */
function Account({ me, waiting }: { me: Person; waiting: number }) {
  return (
    <Card aria-label="Account" className="flex flex-wrap items-center gap-3">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-12 shrink-0 place-content-center rounded-full text-base font-bold text-primary-foreground',
          ownerBg[me],
        )}
      >
        {ownerName[me].charAt(0)}
      </span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="font-semibold">{ownerName[me]}</p>
        <p className={detailClass}>Signed in on this phone</p>
      </div>
      {/* The long wording takes a row of its own. */}
      <Button variant="secondary" className={cn(waiting > 0 && 'w-full')} onClick={() => void signOut()}>
        {signOutWords(waiting)}
      </Button>
    </Card>
  )
}

function WallTimes({ times, onChange }: { times: OnPeriod[]; onChange: (times: OnPeriod[]) => void }) {
  const edit = (index: number, change: Partial<OnPeriod>) =>
    onChange(times.map((period, i) => (i === index ? { ...period, ...change } : period)))

  return (
    <Card aria-label="Wall screen" className="grid gap-3">
      <div className="grid gap-1">
        <CardHeading>Wall screen</CardHeading>
        <p className={detailClass}>On at these times. Off the rest of the day, until someone touches the Samsung.</p>
      </div>
      {times.length === 0 ? (
        <p className="text-summary text-muted-foreground">
          No times set, so the wall stays off until someone wakes it.
        </p>
      ) : (
        <ul>
          {withKeys(times).map(({ period, key }, index) => (
            <li key={key} className="flex h-14 items-center gap-2.5 border-b border-border last:border-b-0">
              <TimeField label="From" value={period.from} onChange={(from) => edit(index, { from })} />
              <span className={detailClass}>to</span>
              <TimeField label="Until" value={period.to} onChange={(to) => edit(index, { to })} />
              <Button
                variant="tertiary"
                size="icon"
                aria-label="Remove this time"
                className="ml-auto text-muted-foreground"
                onClick={() => onChange(times.filter((_, i) => i !== index))}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {times.some((period) => period.to <= period.from) && (
        <p className={detailClass}>An end needs to be after its start, or that time is ignored.</p>
      )}
      <div className="grid gap-1">
        <Button variant="tertiary" onClick={() => onChange([...times, NEW_WALL_TIME])}>
          Add a time
        </Button>
        <Button variant="quiet" onClick={() => onChange(USUAL_WALL_TIMES)}>
          Usual times
        </Button>
      </div>
    </Card>
  )
}

/** A picture for each state, so it is never told by colour alone. */
const SAVING_ICON = { device: Smartphone, saved: CloudCheck, waiting: CloudUpload, undone: CloudAlert }

function SavingCard({ kind, headline, detail }: Saving) {
  const Icon = SAVING_ICON[kind]
  return (
    <Card aria-label="Saving" className="flex items-center gap-3">
      <Icon aria-hidden="true" className="size-6 shrink-0 text-me" />
      <div className="grid min-w-0 flex-1 gap-0.5" aria-live="polite">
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

  return (
    <>
      <ScreenTitle summary="This phone and the wall">Settings</ScreenTitle>
      <div className="flex flex-col gap-3.5">
        {shared ? (
          <Account me={me} waiting={sync.waiting} />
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
        <WallTimes times={settings.wallTimes} onChange={(wallTimes) => saveSettings({ ...settings, wallTimes }, say)} />
        <Card aria-label="Waking the wall">
          <Segmented
            heading
            label="When someone wakes it, stay on for"
            value={String(settings.wakeMinutes)}
            onChange={(value) => saveSettings({ ...settings, wakeMinutes: Number(value) }, say)}
            choices={WAKE_CHOICES.map((minutes) => ({ value: String(minutes), label: `${minutes} min` }))}
          />
        </Card>
        {shared && <GoogleCalendar />}
        <SavingCard {...savingWords(shared, sync, me)} />
        <a href="/wall?on=always" className={buttonVariants({ variant: 'quiet' })}>
          Open the wall on this device
        </a>
      </div>
    </>
  )
}
