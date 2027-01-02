import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { deleteAccount, useAlone, useEmail, useHub, useMoneyKnown } from '@/shared/data/store'
import { isoDate } from '@/shared/dates'
import { TextField } from '@/shared/Field'
import type { Person } from '@/shared/people'
import { myData, myDataName } from '../myData'
import { BottomSheet, ButtonRow, Card, CardHeader } from '../parts'
import { useSay } from '../route'
import { deleteWords } from '../settings'
import { shareFile } from '../shareFile'
import { inputClass } from '../styles'

/** Asks for the password, so a phone left unlocked isn't enough. */
function DeleteAccount({
  alone,
  working,
  onWorking,
  onClose,
}: {
  alone: boolean
  /** Whether the server has been asked and hasn't answered. The sheet can't be closed meanwhile. */
  working: boolean
  onWorking: (working: boolean) => void
  onClose: () => void
}) {
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const remove = async () => {
    onWorking(true)
    setProblem(null)
    /* When it works, the sign-in page takes this one's place. */
    setProblem(await deleteAccount(password, alone).catch(() => 'Something went wrong. Try again.'))
    onWorking(false)
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void remove()
      }}
    >
      <TextField
        label="Your password"
        className={inputClass}
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={setPassword}
      />
      <p className="text-summary empty:hidden" role="alert">
        {problem}
      </p>
      <ButtonRow>
        <Button variant="secondary" disabled={working} onClick={onClose}>
          Keep it
        </Button>
        <Button type="submit" disabled={working}>
          {working ? 'Deleting…' : 'Delete'}
        </Button>
      </ButtonRow>
    </form>
  )
}

/** Taking a copy of everything the hub holds about you, and leaving. `shared` is when there is an account to delete. */
export function YourData({ me, shared }: { me: Person; shared: boolean }) {
  const say = useSay()
  const hub = useHub((d) => d)
  const email = useEmail()
  const known = useMoneyKnown()
  const alone = useAlone()
  const [deleting, setDeleting] = useState(false)
  const [working, setWorking] = useState(false)
  const close = () => setDeleting(false)

  const exportIt = () => {
    const now = new Date()
    const file = new File([myData(hub, me, email, now)], myDataName(me, isoDate(now)), { type: 'application/json' })
    shareFile(file).catch(() => say('Couldn’t export. Try again.', 'failed'))
  }

  return (
    <>
      <Card aria-label="Your data">
        <CardHeader
          title="Your data"
          detail="A copy of your to-dos and plans, and everything you share. Keep the file somewhere private."
        />
        <div className="grid gap-2">
          {/* Until Money has been fetched, a copy would leave it out without saying so. */}
          <Button variant="secondary" disabled={!known} onClick={exportIt}>
            Export my data
          </Button>
          {shared && (
            <Button variant="tertiary" disabled={alone === null} onClick={() => setDeleting(true)}>
              Delete my account
            </Button>
          )}
        </div>
      </Card>
      <BottomSheet
        open={deleting}
        onClose={close}
        busy={working}
        title="Delete your account?"
        note={`${deleteWords(me, alone === true)} Export your data first if you want a copy.`}
      >
        <DeleteAccount alone={alone === true} working={working} onWorking={setWorking} onClose={close} />
      </BottomSheet>
    </>
  )
}
