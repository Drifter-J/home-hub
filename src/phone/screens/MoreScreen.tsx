import { Button } from '@/components/ui/button'
import { USUAL_WALL_TIMES } from '@/shared/data/parse'
import { setMe, signOut, useAuth, useHub, useSync } from '@/shared/data/store'
import type { OnPeriod } from '@/shared/data/types'
import { clockFromMinutes } from '@/shared/dates'
import { PEOPLE, ownerName, type Person } from '@/shared/people'
import { saveSettings } from '../actions'
import { ScreenTitle, Segmented } from '../parts'
import { inputClass } from '../styles'
import { useSay } from '../route'
import { withKeys } from '../wallTimes'
import { GoogleCalendar } from './GoogleCalendar'

const toMinutes = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number)
  return h * 60 + m
}
const WAKE_CHOICES = [5, 10, 30]

export function MoreScreen({ me }: { me: Person }) {
  const say = useSay()
  const settings = useHub((d) => d.settings)
  const auth = useAuth()
  const sync = useSync()
  const shared = auth.status !== 'local'
  const setTimes = (wallTimes: OnPeriod[]) => saveSettings({ ...settings, wallTimes }, say)
  const edit = (index: number, change: Partial<OnPeriod>) =>
    setTimes(settings.wallTimes.map((p, i) => (i === index ? { ...p, ...change } : p)))

  return (
    <>
      <ScreenTitle>Settings</ScreenTitle>
      {shared ? (
        <p className="text-muted-foreground">Signed in as {ownerName[me]}</p>
      ) : (
        <Segmented
          label="Who is using this phone"
          value={me}
          onChange={(person: Person) => setMe(person)}
          choices={PEOPLE.map((value) => ({ value, label: ownerName[value], owner: value }))}
        />
      )}

      {shared && <GoogleCalendar />}

      <h2 className="pt-6 pb-1 text-lg font-bold">Wall screen</h2>
      <p className="pb-2 text-sm text-muted-foreground">
        On at these times. Off the rest of the day, until someone touches the Samsung.
      </p>
      {settings.wallTimes.length === 0 && (
        <p className="py-2 text-muted-foreground">No times set, so the wall stays off until someone wakes it.</p>
      )}
      <ul className="grid gap-2">
        {withKeys(settings.wallTimes).map(({ period, key }, index) => (
          <li key={key} className="flex items-center gap-2 text-muted-foreground">
            <input
              key={`from-${period.from}`}
              className={inputClass}
              type="time"
              aria-label="From"
              defaultValue={clockFromMinutes(period.from)}
              onBlur={(e) => e.target.value && edit(index, { from: toMinutes(e.target.value) })}
            />
            to
            <input
              key={`to-${period.to}`}
              className={inputClass}
              type="time"
              aria-label="Until"
              defaultValue={clockFromMinutes(period.to)}
              onBlur={(e) => e.target.value && edit(index, { to: toMinutes(e.target.value) })}
            />
            <button
              type="button"
              aria-label="Remove this time"
              className="grid size-11 shrink-0 place-content-center active:opacity-60"
              onClick={() => setTimes(settings.wallTimes.filter((_, i) => i !== index))}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      {settings.wallTimes.some((p) => p.to <= p.from) && (
        <p className="pt-2 text-sm text-muted-foreground">
          An end needs to be after its start, or that time is ignored.
        </p>
      )}
      <div className="flex gap-2 pt-3">
        <Button
          variant="outline"
          size="touch"
          className="flex-1"
          onClick={() => setTimes([...settings.wallTimes, { from: 12 * 60, to: 13 * 60 }])}
        >
          + Add a time
        </Button>
        <Button variant="outline" size="touch" className="flex-1" onClick={() => setTimes(USUAL_WALL_TIMES)}>
          Usual times
        </Button>
      </div>
      <div className="pt-4">
        <Segmented
          label="When someone wakes it, stay on for"
          value={String(settings.wakeMinutes)}
          onChange={(value) => saveSettings({ ...settings, wakeMinutes: Number(value) }, say)}
          choices={WAKE_CHOICES.map((m) => ({ value: String(m), label: `${m} min` }))}
        />
      </div>

      <h2 className="pt-6 pb-1 text-lg font-bold">Saving</h2>
      {shared ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {sync.problem ??
            (sync.waiting === 0
              ? 'Everything is saved and shared with the other phone and the wall.'
              : `${sync.waiting} ${sync.waiting === 1 ? 'change is' : 'changes are'} waiting to send. They go when the connection is back.`)}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Everything is saved on this device only.</p>
      )}
      <a href="/wall?on=always" className="flex min-h-11 items-center underline">
        Open the wall on this device
      </a>
      {shared && (
        <Button variant="outline" size="touch" className="mt-4 w-full" onClick={() => void signOut()}>
          {sync.waiting === 0
            ? 'Sign out'
            : `Sign out and lose ${sync.waiting} unsent ${sync.waiting === 1 ? 'change' : 'changes'}`}
        </Button>
      )}
    </>
  )
}
