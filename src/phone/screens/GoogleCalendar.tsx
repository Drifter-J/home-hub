import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { canUse, type CalendarList } from '@/shared/data/google'
import { chooseCalendars, disconnectGoogle, googleCalendars, googleConnectUrl, useGoogle } from '@/shared/data/store'
import { PEOPLE, ownerName, type Person } from '@/shared/people'
import { useNow } from '@/shared/useNow'
import { Badge, BottomSheet, Card, CardHeading, Field } from '../parts'
import { useSay } from '../route'
import { googleWords } from '../settings'
import { inputClass } from '../styles'

type Picked = Record<Person, string>
const NONE: Picked = { meldee: '', jaye: '' }
const noteClass = 'text-summary text-muted-foreground'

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

  if (list === 'loading') return <p className={noteClass}>Asking Google…</p>
  if (list === 'failed') return <p className={noteClass}>Couldn’t reach Google. Close this and try again.</p>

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
        <p className={noteClass}>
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
        <p className="text-label text-muted-foreground">
          For a view-only one, change its sharing in Google Calendar to “Make changes to events”.
        </p>
      )}
      <Button disabled={saving || !canUse(list, picked)} onClick={() => void save()}>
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
    <div className="flex gap-3">
      <Button variant="secondary" className="flex-1" onClick={onClose}>
        Keep it
      </Button>
      <Button className="flex-1" disabled={working} onClick={() => void disconnect()}>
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
  const words = googleWords(status, now.getTime())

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
      <Card aria-label="Google Calendar" className="grid gap-3">
        <div className="grid gap-1">
          <div className="flex items-center justify-between gap-3">
            <CardHeading>Google Calendar</CardHeading>
            <Badge tone={words.tone}>{words.badge}</Badge>
          </div>
          <p className="text-label text-muted-foreground" aria-live="polite">
            {words.detail}
          </p>
        </div>
        {status && (
          <div className="grid gap-2">
            {/* The screen's one main action, and only while something is left to set up. */}
            {needsSignIn ? (
              <Button disabled={starting} onClick={() => void connect()}>
                {status.connected ? 'Reconnect' : 'Connect Google Calendar'}
              </Button>
            ) : (
              <Button variant={status.ready ? 'secondary' : 'primary'} onClick={() => setOpen('calendars')}>
                Choose calendars
              </Button>
            )}
            {status.connected && (
              <Button variant="tertiary" onClick={() => setOpen('disconnect')}>
                Disconnect
              </Button>
            )}
          </div>
        )}
      </Card>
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
