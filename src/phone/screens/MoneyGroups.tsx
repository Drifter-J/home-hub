import { Check, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CURRENCIES, CURRENCY_CODES, balancesFor } from '@/shared/data/money'
import type { Currency, Group, MoneyEntry } from '@/shared/data/types'
import type { Person } from '@/shared/people'
import { deleteGroup, saveGroup } from '../actions'
import { inGroup, owes, whoIsOwed } from '../money'
import { ButtonRow, Dropdown, Field } from '../parts'
import { useSay } from '../route'
import { inputClass, owedText } from '../styles'

/** Says which group Money is showing, and opens the list of them. */
export const GroupButton = ({ name, onOpen }: { name: string; onOpen: () => void }) => (
  <button
    type="button"
    aria-label={`Group, ${name}`}
    onClick={onOpen}
    className={cn(inputClass, 'flex items-center justify-between gap-3 bg-card font-semibold')}
  >
    <span className="truncate">{name}</span>
    <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-ink-quiet" />
  </button>
)

/** Every group with its own balance. They are never added together. */
export function GroupList({
  groups,
  money,
  me,
  shown,
  onPick,
  onNew,
  onEdit,
}: {
  /** Home first, which has no id. */
  groups: (Pick<Group, 'name' | 'currency'> & { id?: string })[]
  money: MoneyEntry[]
  me: Person
  /** The id of the one on screen. Missing for Home. */
  shown: string | undefined
  onPick: (id: string | undefined) => void
  onNew: () => void
  /** Missing when the one on screen is Home, which can't be changed. */
  onEdit?: () => void
}) {
  return (
    <>
      <ul>
        {groups.map(({ id, name, currency }) => {
          const balances = balancesFor(inGroup(money, id), me)
          return (
            <li key={id ?? 'home'} className="border-b border-edge last:border-b-0">
              <button
                type="button"
                aria-current={id === shown}
                onClick={() => onPick(id)}
                className="flex min-h-16 w-full items-center gap-3 rounded-lg py-2 text-left focus-ring-inside active:opacity-60"
              >
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="truncate">{name}</span>
                    {id === shown && <Check aria-hidden="true" className="size-4 shrink-0" />}
                  </span>
                  <span className="text-label text-ink-quiet">{CURRENCIES[currency].name}</span>
                </span>
                <span className="grid shrink-0 justify-items-end gap-1 text-label text-ink-quiet tabular-nums">
                  {balances.length === 0 && <span>Settled up</span>}
                  {balances.map(([code, pence]) => (
                    <span key={code} className={owedText(whoIsOwed(pence, me))}>
                      {owes(pence, me, code)}
                    </span>
                  ))}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <ButtonRow>
        {onEdit && (
          <Button variant="secondary" onClick={onEdit}>
            Edit this group
          </Button>
        )}
        <Button variant="secondary" onClick={onNew}>
          New group
        </Button>
      </ButtonRow>
    </>
  )
}

const currencyChoices = CURRENCY_CODES.map((code) => ({ value: code, label: CURRENCIES[code].name }))

/** Adds a group, or changes `group` if there is one. */
export function GroupForm({
  group,
  empty = false,
  onSaved,
  onDeleted,
}: {
  group?: Group
  /** Nothing is in it, so it can be deleted. */
  empty?: boolean
  onSaved: (id: string) => void
  onDeleted?: () => void
}) {
  const say = useSay()
  const [name, setName] = useState(group?.name ?? '')
  const [currency, setCurrency] = useState<Currency>(group?.currency ?? 'EUR')
  const ready = name.trim() !== ''
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready)
          onSaved(saveGroup({ ...group, name: name.trim(), currency }, say, group ? 'Group saved' : 'Group added'))
      }}
    >
      <Field label="Name">
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="Japan trip"
        />
      </Field>
      <Dropdown label="Usual currency" choices={currencyChoices} value={currency} onChange={setCurrency} />
      <p className="text-label text-ink-quiet">
        New expenses start in this currency. You can change it on any one.
        {group && !empty && ' A group can only be deleted when nothing is in it.'}
      </p>
      <ButtonRow>
        {group && (
          <Button
            variant="secondary"
            disabled={!empty}
            onClick={() => {
              deleteGroup(group.id, say, 'Group deleted')
              onDeleted?.()
            }}
          >
            Delete
          </Button>
        )}
        <Button type="submit" disabled={!ready}>
          Save
        </Button>
      </ButtonRow>
    </form>
  )
}
