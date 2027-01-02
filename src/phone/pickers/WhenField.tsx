import { cn } from '@/lib/utils'
import { SwitchRow } from '../parts'
import { wellClass } from '../styles'
import { TimeRangeField } from './TimeField'
import { endsAfterStart, type When } from './times'

/**
 * One well for when in the day a plan is: all day, or from one time to another. It says so when the end isn't after
 * the start. The picker never makes one like that, so it would have to come from the times it was given.
 */
export function WhenField({ value, onChange }: { value: When; onChange: (when: When) => void }) {
  const { allDay, start, end } = value
  return (
    <>
      <div className={wellClass}>
        <SwitchRow
          label="All day"
          checked={allDay}
          onChange={(on) => onChange({ ...value, allDay: on })}
          className={cn(!allDay && 'border-b border-edge')}
        />
        {!allDay && (
          <TimeRangeField label="Time" value={{ start, end }} onChange={(times) => onChange({ allDay, ...times })} />
        )}
      </div>
      {!endsAfterStart(value) && <p className="text-label text-ink-quiet">The end needs to be after the start.</p>}
    </>
  )
}
