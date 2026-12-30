import { Plus } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  CATEGORIES,
  balanceFor,
  byMonth,
  effectFor,
  formatPence,
  parseAmount,
  parseShare,
  typedPence,
} from '@/shared/data/money'
import { useHub } from '@/shared/data/store'
import type { Category, Expense, MoneyEntry } from '@/shared/data/types'
import { format, fromIso, isoDate } from '@/shared/dates'
import { PEOPLE, otherPerson, ownerName, type Person } from '@/shared/people'
import { deleteMoney, saveMoney } from '../actions'
import { categoryFor } from '../categories'
import { moneyCsv } from '../moneyCsv'
import { balanceLabel, entryWords, matching, owes, sharesFor, splitOf, type AddedBy, type Split } from '../money'
import {
  BottomSheet,
  ButtonRow,
  Card,
  CardStack,
  Dropdown,
  Empty,
  Field,
  ScreenTitle,
  Segmented,
  SwipeRow,
} from '../parts'
import { DateField } from '../pickers/DateField'
import { cardClass, inputClass, ownerBg, wellClass } from '../styles'
import { useSay } from '../route'
import { shareFile } from '../shareFile'

/** Months drawn at first, and added by each tap on "Show older", so years of entries don't slow the screen. */
const MONTHS_AT_A_TIME = 6

const categoryChoices = CATEGORIES.map((category) => ({ value: category, label: category }))

/** Adds an expense, or changes `expense` if there is one. */
function ExpenseForm({ expense, me, onClose }: { expense?: Expense; me: Person; onClose: () => void }) {
  const say = useSay()
  const other = otherPerson(me)
  const [title, setTitle] = useState(expense?.title ?? '')
  /* Until someone chooses, the category follows the name. */
  const [chosen, setChosen] = useState<Category | undefined>(expense?.category)
  const [amount, setAmount] = useState(expense ? typedPence(expense.pence) : '')
  const [paidBy, setPaidBy] = useState<Person>(expense?.paidBy ?? me)
  const [split, setSplit] = useState<Split>(expense ? splitOf(expense) : 'equal')
  const [otherShare, setOtherShare] = useState(
    expense && splitOf(expense) === 'amounts' ? typedPence(expense.shares[otherPerson(expense.paidBy)]) : '',
  )
  const [date, setDate] = useState(() => expense?.date ?? isoDate(new Date()))

  const pence = parseAmount(amount)
  const nonPayer = otherPerson(paidBy)
  const shares = sharesFor(pence, paidBy, split, parseShare(otherShare))
  const ready = title.trim() !== '' && pence !== null && shares !== null
  const preview: MoneyEntry | null = ready
    ? { kind: 'expense', id: '', createdAt: 0, date, title: title.trim(), pence, paidBy, shares, category: chosen }
    : null

  const save = () => {
    if (!preview) return
    const { id: _id, createdAt: _at, ...entry } = preview
    saveMoney({ ...(expense ?? { addedBy: me }), ...entry }, say, expense ? 'Expense saved' : 'Expense added')
    onClose()
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <Field label="What for">
        <input
          className={inputClass}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Groceries"
        />
      </Field>
      <Dropdown
        label="Category"
        choices={categoryChoices}
        value={categoryFor({ category: chosen, title })}
        onChange={setChosen}
      />
      <Field label="Cost in pounds">
        <input
          className={cn(inputClass, 'font-semibold tabular-nums')}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="0.00"
          aria-invalid={amount !== '' && pence === null}
        />
      </Field>
      <Segmented
        label="Paid by"
        value={paidBy}
        onChange={setPaidBy}
        choices={[
          { value: me, label: 'You', owner: me },
          { value: other, label: ownerName[other], owner: other },
        ]}
      />
      <Segmented
        label="Split"
        value={split}
        onChange={setSplit}
        choices={[
          { value: 'equal', label: 'Equally' },
          { value: 'full', label: 'Owed in full' },
          { value: 'amounts', label: 'Amounts' },
        ]}
      />
      {split === 'amounts' && (
        <Field label={`${nonPayer === me ? 'Your' : `${ownerName[nonPayer]}’s`} share in pounds`}>
          <input
            className={cn(inputClass, 'font-semibold tabular-nums')}
            value={otherShare}
            onChange={(e) => setOtherShare(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            aria-invalid={otherShare !== '' && shares === null}
          />
        </Field>
      )}
      <Field label="Date">
        <DateField label="Date" value={date} onChange={setDate} />
      </Field>
      <p className="min-h-5 text-label text-ink-quiet" aria-live="polite">
        {preview
          ? owes(effectFor(preview, me), me)
          : amount !== '' && pence === null
            ? 'Enter an amount such as 38.40'
            : split === 'amounts' && pence !== null && otherShare !== ''
              ? 'The share can’t be more than the cost'
              : ''}
      </p>
      <Button type="submit" disabled={!ready}>
        Save
      </Button>
    </form>
  )
}

function SettleUp({ me, balance, onClose }: { me: Person; balance: number; onClose: () => void }) {
  const say = useSay()
  const from = balance > 0 ? otherPerson(me) : me
  const [amount, setAmount] = useState(typedPence(balance))
  const pence = parseAmount(amount)
  const tooMuch = pence !== null && pence > Math.abs(balance)
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (pence === null || tooMuch) return
        saveMoney({ kind: 'payment', date: isoDate(new Date()), from, pence, addedBy: me }, say, 'Payment recorded')
        onClose()
      }}
    >
      <p>
        {ownerName[from]} paid {ownerName[otherPerson(from)]}
      </p>
      <Field label="Amount in pounds">
        <input
          className={cn(inputClass, 'font-semibold tabular-nums')}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          aria-invalid={pence === null || tooMuch}
        />
      </Field>
      <p className="text-label text-ink-quiet">
        {tooMuch
          ? `That’s more than the ${formatPence(balance)} owed.`
          : 'This records the payment. It doesn’t move any money.'}
      </p>
      <Button type="submit" disabled={pence === null || tooMuch}>
        Record payment
      </Button>
    </form>
  )
}

/** The rows of the detail sheet's well: a name on the left, its value on the right. */
const factClass = 'flex h-11 items-center justify-between gap-3 border-b border-edge last:border-b-0'

function EntryRow({
  entry,
  me,
  onOpen,
  onDelete,
}: {
  entry: MoneyEntry
  me: Person
  onOpen: () => void
  onDelete: () => void
}) {
  const { payer, title, detail, amount, share } = entryWords(entry, me)
  return (
    <li className="border-b border-edge last:border-b-0">
      <SwipeRow name={title} onDelete={onDelete}>
        <button
          type="button"
          onClick={onOpen}
          className="flex h-16 w-full items-center gap-3 rounded-lg text-left focus-ring-inside active:opacity-60"
        >
          {/* The colour is the payer's, and the detail line names them, so it never carries the meaning alone. */}
          <span
            aria-hidden="true"
            className={cn(
              'grid size-9 shrink-0 place-content-center rounded-full text-label font-bold text-page',
              ownerBg[payer],
            )}
          >
            {ownerName[payer].charAt(0)}
          </span>
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="truncate font-semibold">{title}</span>
            <span className="truncate text-label text-ink-quiet">{detail}</span>
          </span>
          <span className="grid shrink-0 justify-items-end gap-1 tabular-nums">
            <span className="font-semibold">{amount}</span>
            {share && <span className="text-label text-ink-quiet">{share}</span>}
          </span>
        </button>
      </SwipeRow>
    </li>
  )
}

function EntryDetail({
  entry,
  me,
  onEdit,
  onDelete,
}: {
  entry: MoneyEntry
  me: Person
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <>
      <p className="text-figure font-bold tabular-nums">{formatPence(entry.pence)}</p>
      {entry.kind === 'expense' ? (
        <dl className={wellClass}>
          <div className={factClass}>
            <dt className="text-ink-quiet">Category</dt>
            <dd className="font-semibold">{categoryFor(entry)}</dd>
          </div>
          <div className={factClass}>
            <dt className="text-ink-quiet">Paid by</dt>
            <dd className="font-semibold">{ownerName[entry.paidBy]}</dd>
          </div>
          {PEOPLE.map((person) => (
            <div key={person} className={factClass}>
              <dt className="text-ink-quiet">{ownerName[person]}’s share</dt>
              <dd className="font-semibold tabular-nums">{formatPence(entry.shares[person])}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>
          {ownerName[entry.from]} paid {ownerName[otherPerson(entry.from)]}
        </p>
      )}
      <div className="grid gap-1 text-ink-quiet">
        <p className="text-summary">{owes(effectFor(entry, me), me)}</p>
        {entry.addedBy && <p className="text-label">Added by {ownerName[entry.addedBy]}</p>}
      </div>
      <ButtonRow>
        <Button variant="secondary" onClick={onDelete}>
          Delete
        </Button>
        {/* A payment is only an amount, so a wrong one is deleted and recorded again. */}
        {entry.kind === 'expense' && <Button onClick={onEdit}>Edit</Button>}
      </ButtonRow>
    </>
  )
}

export function MoneyScreen({ me }: { me: Person }) {
  const say = useSay()
  const money = useHub((d) => d.money)
  const [sheet, setSheet] = useState<'add' | 'settle' | null>(null)
  const [opened, setOpened] = useState<{ id: string; editing: boolean } | null>(null)
  const balance = balanceFor(money, me)
  const [shown, setShown] = useState(MONTHS_AT_A_TIME)
  const [search, setSearch] = useState('')
  const [addedBy, setAddedBy] = useState<AddedBy>('anyone')
  const other = otherPerson(me)
  /* The letters show at once, and a long list catches up. */
  const found = matching(money, useDeferredValue(search), addedBy)
  const months = byMonth(found)
  const open = money.find((e) => e.id === opened?.id)
  const editing = opened?.editing && open?.kind === 'expense' ? open : null
  const close = () => setOpened(null)
  /* Everything, whatever is being searched for, as the balance is. The mark in front tells Excel it holds accents. */
  const exportAll = () => {
    const today = isoDate(new Date())
    const file = new File(['\uFEFF', moneyCsv(money, today)], `home-${today}.csv`, { type: 'text/csv' })
    shareFile(file).catch(() => say('Couldn’t export. Try again.', 'failed'))
  }

  return (
    <>
      <ScreenTitle
        summary="Shared costs, split between you"
        action={
          <Button size="icon" aria-label="Add expense" onClick={() => setSheet('add')}>
            <Plus aria-hidden="true" />
          </Button>
        }
      >
        Money
      </ScreenTitle>
      <CardStack>
        <Card aria-label="Balance">
          <p className="grid gap-1">
            <span className="text-label text-ink-quiet">{balanceLabel(balance, me)}</span>
            <b className="text-figure tabular-nums">{formatPence(balance)}</b>
          </p>
          <ButtonRow>
            <Button variant="secondary" disabled={money.length === 0} onClick={exportAll}>
              Export CSV
            </Button>
            <Button variant="secondary" disabled={balance === 0} onClick={() => setSheet('settle')}>
              Settle up
            </Button>
          </ButtonRow>
        </Card>
        {money.length === 0 && (
          <Empty>No expenses yet. Tap + to add the first one, or record your opening balance as an expense.</Empty>
        )}
        {money.length > 0 && (
          <Card aria-label="Find an expense">
            <Field label="Search by name">
              <input
                type="search"
                className={cn(inputClass, 'appearance-none')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                enterKeyHint="search"
                placeholder="Groceries"
              />
            </Field>
            <Segmented
              label="Added by"
              value={addedBy}
              onChange={setAddedBy}
              choices={[
                { value: 'anyone', label: 'Anyone' },
                { value: me, label: 'You', owner: me },
                { value: other, label: ownerName[other], owner: other },
              ]}
            />
          </Card>
        )}
        {money.length > 0 && found.length === 0 && <Empty>Nothing matches.</Empty>}
        {months.slice(0, shown).map(([month, entries]) => (
          <section key={month} className="grid gap-2 pt-1">
            <h2 className="px-1 text-label font-semibold text-ink-quiet">
              {format(fromIso(`${month}-01`), { month: 'long', year: 'numeric' })}
            </h2>
            <ul className={cn(cardClass, 'py-1')}>
              {entries.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  me={me}
                  onOpen={() => setOpened({ id: entry.id, editing: false })}
                  onDelete={() => deleteMoney(entry.id, say, 'Deleted')}
                />
              ))}
            </ul>
          </section>
        ))}
        {months.length > shown && (
          <Button variant="secondary" onClick={() => setShown((now) => now + MONTHS_AT_A_TIME)}>
            Show older
          </Button>
        )}
      </CardStack>

      <BottomSheet open={sheet === 'add'} onClose={() => setSheet(null)} title="Add expense">
        <ExpenseForm me={me} onClose={() => setSheet(null)} />
      </BottomSheet>
      <BottomSheet open={sheet === 'settle'} onClose={() => setSheet(null)} title="Record a payment">
        <SettleUp me={me} balance={balance} onClose={() => setSheet(null)} />
      </BottomSheet>
      <BottomSheet
        open={!!open}
        onClose={close}
        title={editing ? 'Edit expense' : open?.kind === 'expense' ? open.title : 'Payment'}
        note={
          open && !editing ? format(fromIso(open.date), { weekday: 'long', day: 'numeric', month: 'long' }) : undefined
        }
      >
        {editing && <ExpenseForm expense={editing} me={me} onClose={close} />}
        {open && !editing && (
          <EntryDetail
            entry={open}
            me={me}
            onEdit={() => setOpened({ id: open.id, editing: true })}
            onDelete={() => {
              deleteMoney(open.id, say, 'Deleted')
              close()
            }}
          />
        )}
      </BottomSheet>
    </>
  )
}
