import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { canUse, googleNotice, type CalendarList } from '@/shared/data/google'
import { chooseCalendars, disconnectGoogle, googleCalendars, googleConnectUrl, useGoogle } from '@/shared/data/store'
import { format } from '@/shared/dates'
import { PEOPLE, ownerName, type Person } from '@/shared/people'
import { useNow } from '@/shared/useNow'
import { BottomSheet, Field } from '../parts'
import { useSay } from '../route'
import { inputClass } from '../styles'

type Picked = Record<Person, string>
const NONE: Picked = { meldee: '', jaye: '' }

function CalendarPicker({ onClose }: { onClose: () => void }) {
  const say = useSay()
  const [list, setList] = useState<CalendarList | 'loading' | 'failed'>('loading')
  const [picked, setPicked] = useState(NONE)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let open = true
    void googleCalendars().then((found) => {
      if (!open) return
      setList(found ?? 'failed')
      if (found) setPicked({ ...NONE, ...found.chosen })
    })
    return () => {
      open = false
    }
  }, [])

  if (list === 'loading') return <p className="text-muted-foreground">Asking Google…</p>
  if (list === 'failed')
    return <p className="text-muted-foreground">Couldn’t reach Google. Close this and try again.</p>

  const save = async () => {
    setSaving(true)
    const saved = await chooseCalendars(picked)
    setSaving(false)
    say(saved ? 'Google Calendar is syncing' : 'Couldn’t save that. Try again.')
    if (saved) onClose()
  }

  return (
    <>
      {list.calendars.length < 2 && (
        <p className="text-muted-foreground">
          The hub’s Google account needs both calendars. Share each one with it, then open the link in the email Google
          sends it.
        </p>
      )}
      {PEOPLE.map((person) => (
        <Field key={person} label={`${ownerName[person]}’s calendar`}>
          <select
            className={inputClass}
            value={picked[person]}
            onChange={(e) => setPicked((old) => ({ ...old, [person]: e.target.value }))}
          >
            <option value="">Choose one</option>
            {list.calendars.map((calendar) => (
              <option key={calendar.id} value={calendar.id} disabled={!calendar.writable}>
                {calendar.writable ? calendar.name : `${calendar.name} (view only)`}
              </option>
            ))}
          </select>
        </Field>
      ))}
      {list.calendars.some((calendar) => !calendar.writable) && (
        <p className="text-sm text-muted-foreground">
          For a view-only one, change its sharing in Google Calendar to “Make changes to events”.
        </p>
      )}
      <Button size="touch" disabled={saving || !canUse(list, picked)} onClick={() => void save()}>
        {saving ? 'Saving…' : 'Save'}
      </Button>
    </>
  )
}

function Disconnect({ onClose }: { onClose: () => void }) {
  const say = useSay()
  const [working, setWorking] = useState(false)
  const disconnect = async () => {
    setWorking(true)
    const done = await disconnectGoogle()
    setWorking(false)
    say(done ? 'Google Calendar disconnected' : 'Couldn’t disconnect. Try again in a minute.')
    if (done) onClose()
  }
  return (
    <div className="flex gap-2">
      <Button variant="outline" size="touch" className="flex-1" onClick={onClose}>
        Keep it
      </Button>
      <Button size="touch" className="flex-1" disabled={working} onClick={() => void disconnect()}>
        Disconnect
      </Button>
    </div>
  )
}

/** The Google Calendar part of Settings. */
export function GoogleCalendar() {
  const say = useSay()
  const status = useGoogle()
  const now = useNow()
  const [open, setOpen] = useState<'calendars' | 'disconnect' | null>(null)
  const [starting, setStarting] = useState(false)
  const needsSignIn = !status?.connected || status.problem === 'signed_out'
  const close = () => setOpen(null)

  const connect = async () => {
    setStarting(true)
    const url = await googleConnectUrl()
    /* Before leaving, so the button works again if Back brings this page out of the browser's memory. */
    setStarting(false)
    if (url) return location.assign(url)
    say('Couldn’t reach Google. Try again.')
  }

  return (
    <>
      <h2 className="pt-6 pb-1 text-lg font-bold">Google Calendar</h2>
      <p className="pb-2 text-sm text-muted-foreground" aria-live="polite">
        {!status
          ? 'Checking…'
          : (googleNotice(status, now.getTime()) ??
            (!status.connected
              ? 'Not connected, so plans added here stay in the hub. Sign in with the account both calendars are shared with.'
              : status.syncedAt === undefined
                ? 'Connected. The first update is on its way.'
                : `Up to date at ${format(new Date(status.syncedAt), { hour: '2-digit', minute: '2-digit' })}.`))}
      </p>
      <div className="flex gap-2">
        {status && needsSignIn && (
          <Button size="touch" className="flex-1" disabled={starting} onClick={() => void connect()}>
            {status.connected ? 'Reconnect' : 'Connect Google Calendar'}
          </Button>
        )}
        {status && !needsSignIn && (
          <Button
            variant={status.ready ? 'outline' : 'default'}
            size="touch"
            className="flex-1"
            onClick={() => setOpen('calendars')}
          >
            Choose calendars
          </Button>
        )}
        {status?.connected && (
          <Button variant="outline" size="touch" className="flex-1" onClick={() => setOpen('disconnect')}>
            Disconnect
          </Button>
        )}
      </div>
      <BottomSheet open={open === 'calendars'} onClose={close} title="Whose calendar is whose">
        <CalendarPicker onClose={close} />
      </BottomSheet>
      <BottomSheet
        open={open === 'disconnect'}
        onClose={close}
        title="Disconnect Google Calendar?"
        note="Plans that are in Google leave the hub and the wall, apart from ones over a month old. They stay in Google Calendar, and come back if you connect again."
      >
        <Disconnect onClose={close} />
      </BottomSheet>
    </>
  )
}
