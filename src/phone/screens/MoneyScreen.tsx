import { Ellipsis, Plus } from 'lucide-react'
import { useDeferredValue, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  CATEGORIES,
  CURRENCIES,
  CURRENCY_CODES,
  balancesFor,
  byMonth,
  effectFor,
  formatPence,
  parseAmount,
  parseShare,
  plainAmount,
} from '@/shared/data/money'
import { useHub, useMoneyKnown } from '@/shared/data/store'
import type { Category, Currency, Expense, Group, MoneyEntry } from '@/shared/data/types'
import { format, fromIso, isoDate } from '@/shared/dates'
import { Field, TextField } from '@/shared/Field'
import { PEOPLE, otherPerson, ownerName, type Person } from '@/shared/people'
import { deleteMoney, saveMoney } from '../actions'
import { categoryFor } from '../categories'
import { csvName, moneyCsv } from '../moneyCsv'
import {
  balanceLabel,
  entryWords,
  inGroup,
  matching,
  owes,
  sharesFor,
  splitOf,
  whoOwes,
  type AddedBy,
  type Split,
} from '../money'
import { BottomSheet, ButtonRow, Card, CardStack, Dropdown, Empty, ScreenTitle, Segmented, SwipeRow } from '../parts'
import { DateField } from '../pickers/DateField'
import { cardClass, inputClass, ownerBg, owingText, wellClass } from '../styles'
import { useSay } from '../route'
import { shareFile } from '../shareFile'
import { GroupButton, GroupForm, GroupList } from './MoneyGroups'

/** Months drawn at first, and added by each tap on "Show older", so years of entries don't slow the screen. */
const MONTHS_AT_A_TIME = 6

const categoryChoices = CATEGORIES.map((category) => ({ value: category, label: category }))

const currencyChoices = CURRENCY_CODES.map((code) => ({ value: code, label: code }))

/** Every entry that has no group. It is always there, and can't be renamed or deleted. */
const HOME = { id: undefined, name: 'Home', currency: 'GBP' } as const
type Shown = Group | typeof HOME

/** Whose money it was. You always come first. */
function PaidBy({ me, value, onChange }: { me: Person; value: Person; onChange: (person: Person) => void }) {
  const other = otherPerson(me)
  return (
    <Segmented
      label="Paid by"
      value={value}
      onChange={onChange}
      choices={[
        { value: me, label: 'You', owner: me },
        { value: other, label: ownerName[other], owner: other },
      ]}
    />
  )
}

/** Adds an expense, or changes `expense` if there is one. */
function ExpenseForm({
  expense,
  group,
  me,
  onClose,
}: {
  expense?: Expense
  group: Shown
  me: Person
  onClose: () => void
}) {
  const say = useSay()
  const [title, setTitle] = useState(expense?.title ?? '')
  /* Until someone chooses, the category follows the name. */
  const [chosen, setChosen] = useState<Category | undefined>(expense?.category)
  const [currency, setCurrency] = useState<Currency>(expense?.currency ?? group.currency)

  const [amount, setAmount] = useState(expense ? plainAmount(expense.pence, currency) : '')
  const [paidBy, setPaidBy] = useState<Person>(expense?.paidBy ?? me)
  const [split, setSplit] = useState<Split>(expense ? splitOf(expense) : 'equal')
  const [otherShare, setOtherShare] = useState(
    expense && splitOf(expense) === 'amounts' ? plainAmount(expense.shares[otherPerson(expense.paidBy)], currency) : '',
  )
  const dateId = useId()
  const [date, setDate] = useState(() => expense?.date ?? isoDate(new Date()))

  const { plural, digits } = CURRENCIES[currency]
  const pence = parseAmount(amount, currency)
  const nonPayer = otherPerson(paidBy)
  const typedShare = parseShare(otherShare, currency)
  const shares = sharesFor(pence, paidBy, split, typedShare)
  const shareUnreadable = split === 'amounts' && otherShare !== '' && typedShare === null
  const shareTooMuch = split === 'amounts' && pence !== null && typedShare !== null && typedShare > pence
  const ready = title.trim() !== '' && pence !== null && shares !== null
  const preview: MoneyEntry | null = ready
    ? {
        kind: 'expense',
        id: '',
        createdAt: 0,
        date,
        title: title.trim(),
        pence,
        paidBy,
        shares,
        category: chosen,
        group: group.id,
        currency,
      }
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
      <TextField label="What for" className={inputClass} value={title} onChange={setTitle} placeholder="Groceries" />
      <Dropdown
        label="Category"
        choices={categoryChoices}
        value={categoryFor({ category: chosen, title })}
        onChange={setChosen}
      />
      <div className="grid grid-cols-3 gap-3">
        <Dropdown label="Currency" choices={currencyChoices} value={currency} onChange={setCurrency} />
        <div className="col-span-2">
          <TextField
            label={`Cost in ${plural}`}
            className={cn(inputClass, 'tabular-nums')}
            value={amount}
            onChange={setAmount}
            inputMode="decimal"
            placeholder={plainAmount(0, currency)}
            aria-invalid={amount !== '' && pence === null}
          />
        </div>
      </div>
      <PaidBy me={me} value={paidBy} onChange={setPaidBy} />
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
        <TextField
          label={`${nonPayer === me ? 'Your' : `${ownerName[nonPayer]}’s`} share in ${plural}`}
          className={cn(inputClass, 'tabular-nums')}
          value={otherShare}
          onChange={setOtherShare}
          inputMode="decimal"
          placeholder={plainAmount(0, currency)}
          aria-invalid={shareUnreadable || shareTooMuch}
        />
      )}
      <Field label="Date" id={dateId}>
        <DateField id={dateId} label="Date" value={date} onChange={setDate} />
      </Field>
      <p className="min-h-5 text-label text-ink-quiet" aria-live="polite">
        {preview
          ? owes(effectFor(preview, me), me, currency)
          : (amount !== '' && pence === null) || shareUnreadable
            ? `Enter an amount such as ${digits === 0 ? '3840' : '38.40'}`
            : shareTooMuch
              ? 'The share can’t be more than the cost'
              : ''}
      </p>
      <Button type="submit" disabled={!ready}>
        Save
      </Button>
    </form>
  )
}

/**
 * Records a payment in one currency, from either person. It starts as whoever owes paying all of it back.
 * Give it that currency as its `key`, so the amount starts again with it.
 */
function Payment({
  me,
  group,
  balance,
  currency,
  onClose,
}: {
  me: Person
  group: Shown
  balance: number
  currency: Currency
  onClose: () => void
}) {
  const say = useSay()
  const owing = whoOwes(balance, me)
  /* Only what is owed can be filled in. A payment the other way adds to it, so it could be any amount. */
  const offered = (person: Person) => (person === owing ? plainAmount(Math.abs(balance), currency) : '')
  const [from, setFrom] = useState<Person>(owing ?? me)
  const [amount, setAmount] = useState(() => offered(from))
  const pence = parseAmount(amount, currency)
  const tooMuch = pence !== null && from === owing && pence > Math.abs(balance)
  const payFrom = (person: Person) => {
    if (person === from) return
    setFrom(person)
    /* With nothing owed there was nothing to fill in, so what was typed stands whoever paid it. */
    if (owing) setAmount(offered(person))
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (pence === null || tooMuch) return
        const paid = { date: isoDate(new Date()), from, pence, addedBy: me, group: group.id }
        saveMoney({ kind: 'payment', ...paid, currency }, say, 'Payment recorded')
        onClose()
      }}
    >
      <PaidBy me={me} value={from} onChange={payFrom} />
      <p>
        {ownerName[from]} paid {ownerName[otherPerson(from)]}
      </p>
      <TextField
        label={`Amount in ${CURRENCIES[currency].plural}`}
        className={cn(inputClass, 'tabular-nums')}
        value={amount}
        onChange={setAmount}
        inputMode="decimal"
        placeholder={plainAmount(0, currency)}
        aria-invalid={(amount !== '' && pence === null) || tooMuch}
      />
      <p className="text-label text-ink-quiet">
        {tooMuch
          ? `That’s more than the ${formatPence(balance, currency)} owed.`
          : 'This records the payment. It doesn’t move any money.'}
      </p>
      <Button type="submit" disabled={pence === null || tooMuch}>
        Record payment
      </Button>
    </form>
  )
}

/**
 * Each currency is settled on its own, so with more than one, it asks which. With nothing owed, a payment can still be
 * recorded in the group's currency.
 */
function SettleUp({
  me,
  group,
  balances,
  onClose,
}: {
  me: Person
  group: Shown
  balances: [Currency, number][]
  onClose: () => void
}) {
  /* Set when the sheet opens, so a balance arriving from the other phone can't change what is being typed. */
  const [chosen, setChosen] = useState<Currency>(balances[0]?.[0] ?? group.currency)
  const [nothingOwed] = useState(balances.length === 0)
  const settling = balances.find(([code]) => code === chosen)
  const payment = (balance: number) => (
    <Payment key={chosen} me={me} group={group} balance={balance} currency={chosen} onClose={onClose} />
  )
  if (nothingOwed) return payment(settling?.[1] ?? 0)
  return (
    <>
      {balances.length > 1 && (
        <Dropdown
          label="What to settle"
          choices={balances.map(([code, pence]) => ({ value: code, label: owes(pence, me, code) }))}
          value={settling ? chosen : null}
          onChange={setChosen}
        />
      )}
      {settling ? payment(settling[1]) : <p>Nothing is owed in {CURRENCIES[chosen].plural} any more.</p>}
    </>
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
  const { payer, title, detail, amount, share, owing } = entryWords(entry, me)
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
            {share && <span className={cn('text-label text-ink-quiet', owingText(owing))}>{share}</span>}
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
  const { currency } = entry
  const effect = effectFor(entry, me)
  /* A payment is money handed over, not a debt, so its line stays grey. */
  const owing = entry.kind === 'expense' ? whoOwes(effect, me) : null
  return (
    <>
      <p className="text-figure font-bold tabular-nums">{formatPence(entry.pence, currency)}</p>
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
              <dd className="font-semibold tabular-nums">{formatPence(entry.shares[person], currency)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>
          {ownerName[entry.from]} paid {ownerName[otherPerson(entry.from)]}
        </p>
      )}
      <div className="grid gap-1 text-ink-quiet">
        <p className={cn('text-summary', owingText(owing))}>{owes(effect, me, currency)}</p>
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

/** What the list is narrowed to. */
interface Find {
  search: string
  addedBy: AddedBy
}
const EVERYTHING: Find = { search: '', addedBy: 'anyone' }

/** Narrows the list to a name, to what one person added, or both. */
function FindCard({
  me,
  find,
  onChange,
  onClose,
}: {
  me: Person
  find: Find
  onChange: (find: Find) => void
  onClose: () => void
}) {
  const other = otherPerson(me)
  return (
    <Card aria-label="Find an expense">
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <TextField
            label="Search by name"
            type="search"
            /* The browser draws a cross of its own in a search field. One is enough. */
            className={cn(inputClass, 'appearance-none [&::-webkit-search-cancel-button]:hidden')}
            value={find.search}
            onChange={(search) => onChange({ ...find, search })}
            enterKeyHint="search"
            placeholder="Groceries"
          />
        </div>
        {/* A word, as the cross in the field only clears what was typed. */}
        <Button variant="quiet" aria-label="Close search and filter" onClick={onClose}>
          Close
        </Button>
      </div>
      <Segmented
        label="Added by"
        value={find.addedBy}
        onChange={(addedBy) => onChange({ ...find, addedBy })}
        choices={[
          { value: 'anyone', label: 'Anyone' },
          { value: me, label: 'You', owner: me },
          { value: other, label: ownerName[other], owner: other },
        ]}
      />
    </Card>
  )
}

type SheetName = 'add' | 'actions' | 'settle' | 'groups' | 'newGroup' | 'editGroup'

export function MoneyScreen({
  me,
  groupId,
  onGroup,
}: {
  me: Person
  /** The group to show. Missing for Home. */
  groupId: string | undefined
  onGroup: (id: string | undefined) => void
}) {
  const say = useSay()
  const known = useMoneyKnown()
  const everything = useHub((d) => d.money)
  const groups = useHub((d) => d.groups)
  /* Home too when the other phone has deleted the group. */
  const group: Shown = groups.find((g) => g.id === groupId) ?? HOME
  const money = inGroup(everything, group.id)
  /* Each sheet is for the group it was opened in. If that goes, so does the sheet, and nothing in it lands in Home. */
  const [opening, setOpening] = useState<{ sheet: SheetName; group: string | undefined } | null>(null)
  const sheet = opening && opening.group === group.id ? opening.sheet : null
  const setSheet = (name: SheetName) => setOpening({ sheet: name, group: group.id })
  const [opened, setOpened] = useState<{ id: string; editing: boolean } | null>(null)
  const balances = balancesFor(money, me)
  const figures: [Currency, number][] = balances.length > 0 ? balances : [[group.currency, 0]]
  const [shown, setShown] = useState(MONTHS_AT_A_TIME)
  /* Null while the search card is closed, so nothing out of sight can narrow the list. */
  const [find, setFind] = useState<Find | null>(null)
  const { search, addedBy } = find ?? EVERYTHING
  /* The letters show at once, and a long list catches up. */
  const found = matching(money, useDeferredValue(search), addedBy)
  const months = byMonth(found)
  const open = money.find((e) => e.id === opened?.id)
  const editing = opened?.editing && open?.kind === 'expense' ? open : null
  const close = () => setOpened(null)
  const closeSheet = () => setOpening(null)
  const show = (id: string | undefined) => {
    onGroup(id)
    setShown(MONTHS_AT_A_TIME)
    setFind(null)
    closeSheet()
  }
  /* Everything in the group, whatever is being searched for, as the balance is. The mark in front tells Excel it holds accents. */
  const exportAll = () => {
    const today = isoDate(new Date())
    const file = new File(['\uFEFF', moneyCsv(money, today)], csvName(group.name, today), { type: 'text/csv' })
    shareFile(file).catch(() => say('Couldn’t export. Try again.', 'failed'))
  }

  if (!known) {
    return (
      <>
        <ScreenTitle summary="Shared costs, split between you">Money</ScreenTitle>
        <Empty>Fetching your expenses. The first time, this needs a connection.</Empty>
      </>
    )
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
        <GroupButton name={group.name} onOpen={() => setSheet('groups')} />
        <Card aria-label="Balance" className="flex items-start">
          <div className="grid min-w-0 flex-1 gap-3">
            {figures.map(([currency, pence]) => (
              <p key={currency} className="grid gap-1">
                <span className="text-label text-ink-quiet">{balanceLabel(pence, me)}</span>
                <b className={cn('text-figure tabular-nums', owingText(whoOwes(pence, me)))}>
                  {formatPence(pence, currency)}
                </b>
              </p>
            ))}
          </div>
          <Button variant="tertiary" size="icon" aria-label="More actions" onClick={() => setSheet('actions')}>
            <Ellipsis aria-hidden="true" />
          </Button>
        </Card>
        {money.length === 0 && (
          <Empty>
            No expenses yet. Tap + to add the first one
            {group.id === undefined && ', or record your opening balance as an expense'}.
          </Empty>
        )}
        {find && money.length > 0 && <FindCard me={me} find={find} onChange={setFind} onClose={() => setFind(null)} />}
        {money.length > 0 && found.length === 0 && <Empty>Nothing matches.</Empty>}
        {months.slice(0, shown).map(([month, entries]) => (
          <section key={month} className="grid gap-2">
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

      <BottomSheet
        open={sheet === 'add'}
        onClose={closeSheet}
        title="Add expense"
        note={groups.length > 0 ? group.name : undefined}
      >
        <ExpenseForm group={group} me={me} onClose={closeSheet} />
      </BottomSheet>
      <BottomSheet
        open={sheet === 'actions'}
        onClose={closeSheet}
        title="More actions"
        note={groups.length > 0 ? group.name : undefined}
      >
        <div className="grid gap-3">
          <Button
            variant="secondary"
            disabled={money.length === 0}
            onClick={() => {
              /* One that is already open keeps what was typed. */
              setFind((now) => now ?? EVERYTHING)
              closeSheet()
            }}
          >
            Search and filter
          </Button>
          <Button variant="secondary" onClick={() => setSheet('settle')}>
            Settle up
          </Button>
          <Button
            variant="secondary"
            disabled={money.length === 0}
            onClick={() => {
              exportAll()
              closeSheet()
            }}
          >
            Export CSV
          </Button>
        </div>
      </BottomSheet>
      <BottomSheet
        open={sheet === 'settle'}
        onClose={closeSheet}
        title="Record a payment"
        note={groups.length > 0 ? group.name : undefined}
      >
        <SettleUp me={me} group={group} balances={balances} onClose={closeSheet} />
      </BottomSheet>
      <BottomSheet
        open={sheet === 'groups' || sheet === 'newGroup' || sheet === 'editGroup'}
        onClose={closeSheet}
        title={sheet === 'newGroup' ? 'New group' : sheet === 'editGroup' ? 'Edit group' : 'Groups'}
      >
        {sheet === 'newGroup' && <GroupForm onSaved={show} />}
        {sheet === 'editGroup' && group.id && (
          <GroupForm group={group} empty={money.length === 0} onSaved={show} onDeleted={() => show(undefined)} />
        )}
        {sheet === 'groups' && (
          <GroupList
            groups={[HOME, ...groups.toSorted((a, b) => b.createdAt - a.createdAt)]}
            money={everything}
            me={me}
            shown={group.id}
            onPick={show}
            onNew={() => setSheet('newGroup')}
            onEdit={group.id ? () => setSheet('editGroup') : undefined}
          />
        )}
      </BottomSheet>
      <BottomSheet
        open={!!open}
        onClose={close}
        title={editing ? 'Edit expense' : open?.kind === 'expense' ? open.title : 'Payment'}
        note={
          open && !editing ? format(fromIso(open.date), { weekday: 'long', day: 'numeric', month: 'long' }) : undefined
        }
      >
        {editing && <ExpenseForm expense={editing} group={group} me={me} onClose={close} />}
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
