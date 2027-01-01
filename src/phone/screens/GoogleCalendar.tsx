import { Suspense, use, useState } from 'react'
import { Button } from '@/components/ui/button'
import { canUse, type CalendarList } from '@/shared/data/google'
import { chooseCalendars, disconnectGoogle, googleCalendars, googleConnectUrl, useGoogle } from '@/shared/data/store'
import { PEOPLE, ownerName, type Person } from '@/shared/people'
import { useNow } from '@/shared/useNow'
import { Badge, BottomSheet, ButtonRow, Card, CardHeader, Dropdown } from '../parts'
import { useSay } from '../route'
import { googleWords } from '../settings'

type Picked = Record<Person, string>
const NONE: Picked = { meldee: '', jaye: '' }
const noteClass = 'text-summary text-ink-quiet'

type Asking = ReturnType<typeof googleCalendars>

/** Waits for Google's answer, so it goes inside `Suspense`. */
function CalendarPicker({ asking, onClose }: { asking: Asking; onClose: () => void }) {
  const list = use(asking)
  if (!list) return <p className={noteClass}>Couldn’t reach Google. Close this and try again.</p>
  return <CalendarChoices list={list} onClose={onClose} />
}

function CalendarChoices({ list, onClose }: { list: CalendarList; onClose: () => void }) {
  const say = useSay()
  const [picked, setPicked] = useState<Picked>({ ...NONE, ...list.chosen })
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    const saved = await chooseCalendars(picked)
    setSaving(false)
    if (saved) say('Google Calendar is syncing')
    else say('Couldn’t save that. Try again.', 'failed')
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
        <Dropdown
          key={person}
          label={`${ownerName[person]}’s calendar`}
          value={picked[person] || null}
          onChange={(id) => setPicked((old) => ({ ...old, [person]: id }))}
          choices={list.calendars.map(({ id, name, writable }) => ({
            value: id,
            label: writable ? name : `${name} (view only)`,
            disabled: !writable,
          }))}
        />
      ))}
      {list.calendars.some((calendar) => !calendar.writable) && (
        <p className="text-label text-ink-quiet">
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
    if (done) say('Google Calendar disconnected')
    else say('Couldn’t disconnect. Try again in a minute.', 'failed')
    if (done) onClose()
  }
  return (
    <ButtonRow>
      <Button variant="secondary" onClick={onClose}>
        Keep it
      </Button>
      <Button disabled={working} onClick={() => void disconnect()}>
        Disconnect
      </Button>
    </ButtonRow>
  )
}

/** The Google Calendar part of Settings. */
export function GoogleCalendar() {
  const say = useSay()
  const status = useGoogle()
  const now = useNow()
  const [open, setOpen] = useState<'calendars' | 'disconnect' | null>(null)
  /** Asked afresh each time the sheet opens, and kept while it slides away. */
  const [asking, setAsking] = useState<Asking | null>(null)
  const [starting, setStarting] = useState(false)
  const needsSignIn = !status?.connected || status.problem === 'signed_out'
  const close = () => setOpen(null)
  const words = googleWords(status, now.getTime())

  const choose = () => {
    setAsking(googleCalendars())
    setOpen('calendars')
  }

  const connect = async () => {
    setStarting(true)
    const url = await googleConnectUrl()
    /* Before leaving, so the button works again if Back brings this page out of the browser's memory. */
    setStarting(false)
    if (url) return location.assign(url)
    say('Couldn’t reach Google. Try again.', 'failed')
  }

  return (
    <>
      <Card aria-label="Google Calendar">
        <CardHeader title="Google Calendar" detail={words.detail} live>
          <Badge tone={words.tone}>{words.badge}</Badge>
        </CardHeader>
        {status && (
          <div className="grid gap-2">
            {/* The screen's one main action, and only while something is left to set up. */}
            {needsSignIn ? (
              <Button disabled={starting} onClick={() => void connect()}>
                {status.connected ? 'Reconnect' : 'Connect Google Calendar'}
              </Button>
            ) : (
              <Button variant={status.ready ? 'secondary' : 'primary'} onClick={choose}>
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
        {asking && (
          <Suspense fallback={<p className={noteClass}>Asking Google…</p>}>
            <CalendarPicker asking={asking} onClose={close} />
          </Suspense>
        )}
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
