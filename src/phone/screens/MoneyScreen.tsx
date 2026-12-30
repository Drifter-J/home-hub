import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { balanceFor, byMonth, effectFor, formatPence, parseAmount, parseShare } from '@/shared/data/money'
import { useHub } from '@/shared/data/store'
import type { MoneyEntry } from '@/shared/data/types'
import { format, fromIso, isoDate } from '@/shared/dates'
import { otherPerson, ownerName, type Person } from '@/shared/people'
import { addMoney, deleteMoney } from '../actions'
import { balanceLabel, entryWords, owes, sharesFor, type Split } from '../money'
import { AvatarLink, BottomSheet, Card, Empty, Field, ScreenTitle, Segmented } from '../parts'
import { DateField } from '../pickers/DateField'
import { cardClass, inputClass, ownerBg, wellClass } from '../styles'
import { useSay } from '../route'

/** Months drawn at first, and added by each tap on "Show older", so years of entries don't slow the screen. */
const MONTHS_AT_A_TIME = 6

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
  const shares = sharesFor(pence, paidBy, split, parseShare(otherShare))
  const ready = title.trim() !== '' && pence !== null && shares !== null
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
      <p className="min-h-5 text-label text-muted-foreground" aria-live="polite">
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
      <p className="text-label text-muted-foreground">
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
const factClass = 'flex h-13 items-center justify-between gap-3 border-b border-border last:border-b-0'

function EntryRow({ entry, me, onOpen }: { entry: MoneyEntry; me: Person; onOpen: () => void }) {
  const { payer, title, detail, amount, share } = entryWords(entry, me)
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        className="flex h-16 w-full items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-60"
      >
        {/* The colour is the payer's, and the detail line names them, so it never carries the meaning alone. */}
        <span
          aria-hidden="true"
          className={cn(
            'grid size-9 shrink-0 place-content-center rounded-full text-label font-bold text-primary-foreground',
            ownerBg[payer],
          )}
        >
          {ownerName[payer].charAt(0)}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate font-semibold">{title}</span>
          <span className="truncate text-label text-muted-foreground">{detail}</span>
        </span>
        <span className="grid shrink-0 justify-items-end gap-0.5 tabular-nums">
          <span className="font-semibold">{amount}</span>
          {share && <span className="text-label text-muted-foreground">{share}</span>}
        </span>
      </button>
    </li>
  )
}

function EntryDetail({ entry, me, onDelete }: { entry: MoneyEntry; me: Person; onDelete: () => void }) {
  return (
    <>
      <p className="text-figure font-bold tabular-nums">{formatPence(entry.pence)}</p>
      {entry.kind === 'expense' ? (
        <dl className={wellClass}>
          <div className={factClass}>
            <dt className="text-muted-foreground">Paid by</dt>
            <dd className="font-semibold">{ownerName[entry.paidBy]}</dd>
          </div>
          <div className={factClass}>
            <dt className="text-muted-foreground">Meldee’s share</dt>
            <dd className="font-semibold tabular-nums">{formatPence(entry.shares.meldee)}</dd>
          </div>
          <div className={factClass}>
            <dt className="text-muted-foreground">Jaye’s share</dt>
            <dd className="font-semibold tabular-nums">{formatPence(entry.shares.jaye)}</dd>
          </div>
        </dl>
      ) : (
        <p>
          {ownerName[entry.from]} paid {ownerName[otherPerson(entry.from)]}
        </p>
      )}
      <p className="text-summary text-muted-foreground">{owes(effectFor(entry, me), me)}</p>
      <Button variant="secondary" onClick={onDelete}>
        Delete
      </Button>
    </>
  )
}

export function MoneyScreen({ me }: { me: Person }) {
  const say = useSay()
  const money = useHub((d) => d.money)
  const [sheet, setSheet] = useState<'add' | 'settle' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const balance = balanceFor(money, me)
  const [shown, setShown] = useState(MONTHS_AT_A_TIME)
  const months = byMonth(money)
  const open = money.find((e) => e.id === openId)

  return (
    <>
      <ScreenTitle summary="Shared costs, split between you" action={<AvatarLink me={me} />}>
        Money
      </ScreenTitle>
      <div className="flex flex-col gap-3.5">
        <Card aria-label="Balance" className="grid gap-4">
          <p className="grid gap-0.5">
            <span className="text-label text-muted-foreground">{balanceLabel(balance, me)}</span>
            <b className="text-figure tabular-nums">{formatPence(balance)}</b>
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button onClick={() => setSheet('add')}>Add expense</Button>
            <Button variant="secondary" disabled={balance === 0} onClick={() => setSheet('settle')}>
              Settle up
            </Button>
          </div>
        </Card>
        {money.length === 0 && (
          <Empty>No expenses yet. Add the first one, or record your opening balance as an expense.</Empty>
        )}
        {months.slice(0, shown).map(([month, entries]) => (
          <section key={month} className="grid gap-2 pt-1">
            <h2 className="px-1 text-label font-semibold text-muted-foreground">
              {format(fromIso(`${month}-01`), { month: 'long', year: 'numeric' })}
            </h2>
            <ul className={cn(cardClass, 'py-1')}>
              {entries.map((entry) => (
                <EntryRow key={entry.id} entry={entry} me={me} onOpen={() => setOpenId(entry.id)} />
              ))}
            </ul>
          </section>
        ))}
        {months.length > shown && (
          <Button variant="secondary" onClick={() => setShown((now) => now + MONTHS_AT_A_TIME)}>
            Show older
          </Button>
        )}
      </div>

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
          <EntryDetail
            entry={open}
            me={me}
            onDelete={() => {
              deleteMoney(open.id, say, 'Deleted')
              setOpenId(null)
            }}
          />
        )}
      </BottomSheet>
    </>
  )
}
