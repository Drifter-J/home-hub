import { Button } from '@/components/ui/button'
import { useEmail, useHub, useMoneyKnown } from '@/shared/data/store'
import { isoDate } from '@/shared/dates'
import type { Person } from '@/shared/people'
import { myData, myDataName } from '../myData'
import { Card, CardHeader } from '../parts'
import { useSay } from '../route'
import { shareFile } from '../shareFile'

/** Taking a copy of everything the hub holds about you. */
export function YourData({ me }: { me: Person }) {
  const say = useSay()
  const hub = useHub((d) => d)
  const email = useEmail()
  const known = useMoneyKnown()

  const exportIt = () => {
    const now = new Date()
    const file = new File([myData(hub, me, email, now)], myDataName(me, isoDate(now)), { type: 'application/json' })
    shareFile(file).catch(() => say('Couldn’t export. Try again.', 'failed'))
  }

  return (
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
      </div>
    </Card>
  )
}
