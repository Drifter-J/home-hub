import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  balanceFor,
  byMonth,
  categoryIcon,
  effectFor,
  formatPence,
  owedInFull,
  parseAmount,
  parseShare,
  splitEqually,
} from '@/shared/data/money'
import { useHub } from '@/shared/data/store'
import type { MoneyEntry } from '@/shared/data/types'
import { format, fromIso, isIsoDate, isoDate } from '@/shared/dates'
import { otherPerson, ownerName, type Person } from '@/shared/people'
import { addMoney, deleteMoney } from '../actions'
import { BottomSheet, Empty, Field, ScreenTitle, Segmented } from '../parts'
import { inputClass, ownerBg, ownerText } from '../styles'
import { useSay } from '../route'

/** Months drawn at first, and added by each tap on "Show older", so years of entries don't slow the screen. */
const MONTHS_AT_A_TIME = 6

type Split = 'equal' | 'full' | 'amounts'

/** "Meldee owes you £19.20", from the point of view of the person holding the phone. */
function owes(pence: number, me: Person): string {
  const other = ownerName[otherPerson(me)]
  if (pence === 0) return 'Nothing owed'
  return pence > 0 ? `${other} owes you ${formatPence(pence)}` : `You owe ${other} ${formatPence(pence)}`
}

function AddExpense({ me, onClose }: { me: Person; onClose: () => void }) {
  const say = useSay()
  const other = otherPerson(me)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState<Person>(me)
  const [split, setSplit] = useState<Split>('equal')
  const [otherShare, setOtherShare] = useState('')
  const [date, setDate] = useState(() => isoDate(new Date()))

  const pence = parseAmount(amount)
  const nonPayer = otherPerson(paidBy)
  const typedShare = parseShare(otherShare)
  const shares =
    pence === null
      ? null
      : split === 'equal'
        ? splitEqually(pence, paidBy)
        : split === 'full'
          ? owedInFull(pence, paidBy)
          : typedShare !== null && typedShare <= pence
            ? ({ [nonPayer]: typedShare, [paidBy]: pence - typedShare } as Record<Person, number>)
            : null
  const ready = title.trim() !== '' && pence !== null && shares !== null && isIsoDate(date)
  const preview: MoneyEntry | null = ready
    ? { kind: 'expense', id: '', createdAt: 0, date, title: title.trim(), pence, paidBy, shares }
    : null

  const save = () => {
    if (!preview) return
    const { id: _id, createdAt: _at, ...entry } = preview
    addMoney(entry, say, 'Expense added')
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
      <Field label="Cost in pounds">
        <input
          className={cn(inputClass, 'text-2xl font-bold')}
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
            className={inputClass}
            value={otherShare}
            onChange={(e) => setOtherShare(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            aria-invalid={otherShare !== '' && shares === null}
          />
        </Field>
      )}
      <Field label="Date">
        <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <p className="min-h-6 text-sm text-muted-foreground" aria-live="polite">
        {preview
          ? owes(effectFor(preview, me), me)
          : amount !== '' && pence === null
            ? 'Enter an amount such as 38.40'
            : split === 'amounts' && pence !== null && otherShare !== ''
              ? 'The share can’t be more than the cost'
              : ''}
      </p>
      <Button type="submit" size="touch" disabled={!ready}>
        Save
      </Button>
    </form>
  )
}

function SettleUp({ me, balance, onClose }: { me: Person; balance: number; onClose: () => void }) {
  const say = useSay()
  const from = balance > 0 ? otherPerson(me) : me
  const [amount, setAmount] = useState(formatPence(balance).slice(1).replace(/,/g, ''))
  const pence = parseAmount(amount)
  const tooMuch = pence !== null && pence > Math.abs(balance)
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (pence === null || tooMuch) return
        addMoney({ kind: 'payment', date: isoDate(new Date()), from, pence }, say, 'Payment recorded')
        onClose()
      }}
    >
      <p className="text-center">
        {ownerName[from]} paid {ownerName[otherPerson(from)]}
      </p>
      <Field label="Amount in pounds">
        <input
          className={cn(inputClass, 'text-center text-3xl font-bold')}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          aria-invalid={pence === null || tooMuch}
        />
      </Field>
      <p className="text-sm text-muted-foreground">
        {tooMuch
          ? `That’s more than the ${formatPence(balance)} owed.`
          : 'This records the payment. It doesn’t move any money.'}
      </p>
      <Button type="submit" size="touch" disabled={pence === null || tooMuch}>
        Record payment
      </Button>
    </form>
  )
}

function EntryRow({ entry, me, onOpen }: { entry: MoneyEntry; me: Person; onOpen: () => void }) {
  const date = fromIso(entry.date)
  const effect = effectFor(entry, me)
  /* The amount takes the colour of the person who is owed. */
  const owed = effect >= 0 ? me : otherPerson(me)
  const payer = entry.kind === 'expense' ? entry.paidBy : entry.from
  return (
    <li className="border-b border-border">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 w-full items-center gap-2.5 py-1.5 text-left active:opacity-60"
      >
        <span className="w-7 shrink-0 text-center text-xs text-muted-foreground">
          {format(date, { month: 'short' })}
          <b className="block text-base font-medium text-foreground">{date.getDate()}</b>
        </span>
        <span className="grid size-9 shrink-0 place-content-center rounded-lg bg-secondary text-lg">
          {entry.kind === 'expense' ? categoryIcon(entry.title) : '💷'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {entry.kind === 'expense'
              ? entry.title
              : `${ownerName[entry.from]} paid ${ownerName[otherPerson(entry.from)]}`}
          </span>
          <span className="block truncate text-sm text-muted-foreground">
            {entry.kind === 'expense'
              ? `${payer === me ? 'You' : ownerName[payer]} paid ${formatPence(entry.pence)}`
              : 'Payment'}
          </span>
        </span>
        <span className={cn('shrink-0 text-right text-xs', ownerText[owed])}>
          {entry.kind === 'payment' ? 'paid' : effect >= 0 ? 'you lent' : 'you borrowed'}
          <b className="block text-base">{formatPence(entry.kind === 'payment' ? entry.pence : effect)}</b>
        </span>
      </button>
    </li>
  )
}

export function MoneyScreen({ me }: { me: Person }) {
  const say = useSay()
  const money = useHub((d) => d.money)
  const [sheet, setSheet] = useState<'add' | 'settle' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const balance = balanceFor(money, me)
  const other = otherPerson(me)
  const [shown, setShown] = useState(MONTHS_AT_A_TIME)
  const months = byMonth(money)
  const open = money.find((e) => e.id === openId)

  return (
    <>
      <ScreenTitle>Money</ScreenTitle>
      <div className="flex items-center gap-3 pb-3">
        <span
          className={cn(
            'grid size-12 shrink-0 place-content-center rounded-full text-xl font-bold text-primary-foreground',
            ownerBg[other],
          )}
        >
          {ownerName[other].charAt(0)}
        </span>
        <p>
          {balance === 0 ? (
            <b className="text-xl">You are all settled up</b>
          ) : balance > 0 ? (
            `${ownerName[other]} owes you`
          ) : (
            `You owe ${ownerName[other]}`
          )}
          {balance !== 0 && (
            <b className={cn('block text-4xl tracking-tight', ownerText[balance > 0 ? me : other])}>
              {formatPence(balance)}
            </b>
          )}
        </p>
      </div>
      <div className="flex gap-2 pb-2">
        <Button size="touch" className="flex-1" onClick={() => setSheet('add')}>
          + Add expense
        </Button>
        <Button
          size="touch"
          variant="outline"
          className="flex-1"
          disabled={balance === 0}
          onClick={() => setSheet('settle')}
        >
          Settle up
        </Button>
      </div>
      {money.length === 0 && (
        <Empty>No expenses yet. Add the first one, or record your opening balance as an expense.</Empty>
      )}
      {months.slice(0, shown).map(([month, entries]) => (
        <section key={month}>
          <h2 className="pt-4 pb-1 text-sm text-muted-foreground">
            {format(fromIso(`${month}-01`), { month: 'long', year: 'numeric' })}
          </h2>
          <ul>
            {entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} me={me} onOpen={() => setOpenId(entry.id)} />
            ))}
          </ul>
        </section>
      ))}
      {months.length > shown && (
        <Button
          variant="outline"
          size="touch"
          className="mt-4 w-full"
          onClick={() => setShown((now) => now + MONTHS_AT_A_TIME)}
        >
          Show older
        </Button>
      )}

      <BottomSheet open={sheet === 'add'} onClose={() => setSheet(null)} title="Add expense">
        <AddExpense me={me} onClose={() => setSheet(null)} />
      </BottomSheet>
      <BottomSheet open={sheet === 'settle'} onClose={() => setSheet(null)} title="Record a payment">
        <SettleUp me={me} balance={balance} onClose={() => setSheet(null)} />
      </BottomSheet>
      <BottomSheet
        open={!!open}
        onClose={() => setOpenId(null)}
        title={open?.kind === 'expense' ? open.title : 'Payment'}
        note={open && format(fromIso(open.date), { weekday: 'long', day: 'numeric', month: 'long' })}
      >
        {open && (
          <>
            <p className="text-4xl font-bold tracking-tight">{formatPence(open.pence)}</p>
            {open.kind === 'expense' ? (
              <dl className="grid grid-cols-2 gap-y-1">
                <dt className="text-muted-foreground">Paid by</dt>
                <dd className="text-right">{ownerName[open.paidBy]}</dd>
                <dt className="text-muted-foreground">Meldee’s share</dt>
                <dd className="text-right">{formatPence(open.shares.meldee)}</dd>
                <dt className="text-muted-foreground">Jaye’s share</dt>
                <dd className="text-right">{formatPence(open.shares.jaye)}</dd>
              </dl>
            ) : (
              <p>
                {ownerName[open.from]} paid {ownerName[otherPerson(open.from)]}
              </p>
            )}
            <p className={cn('font-semibold', ownerText[effectFor(open, me) >= 0 ? me : other])}>
              {owes(effectFor(open, me), me)}
            </p>
            <Button
              variant="outline"
              size="touch"
              onClick={() => {
                deleteMoney(open.id, say, 'Deleted')
                setOpenId(null)
              }}
            >
              Delete
            </Button>
          </>
        )}
      </BottomSheet>
    </>
  )
}
