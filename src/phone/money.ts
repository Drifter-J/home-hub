import { effectFor, formatPence, owedInFull, splitEqually } from '@/shared/data/money'
import type { Currency, Expense, MoneyEntry } from '@/shared/data/types'
import { format, fromIso } from '@/shared/dates'
import { otherPerson, ownerName, type Person } from '@/shared/people'

/** The words Money puts on screen. All sums stay in whole pence; nothing here does arithmetic of its own. */

export type Split = 'equal' | 'full' | 'amounts'

/** "Mel owes you £19.20", from the point of view of the person holding the phone. */
export function owes(pence: number, me: Person, currency: Currency = 'GBP'): string {
  const other = ownerName[otherPerson(me)]
  if (pence === 0) return 'Nothing owed'
  const amount = formatPence(pence, currency)
  return pence > 0 ? `${other} owes you ${amount}` : `You owe ${other} ${amount}`
}

/** Who is owed, for an amount that is positive when it is owed to `me`. What is owed is drawn in their colour. */
export function whoIsOwed(pence: number, me: Person): Person | null {
  if (pence === 0) return null
  return pence > 0 ? me : otherPerson(me)
}

/** The small line over the balance. The figure under it says how much. */
export function balanceLabel(balance: number, me: Person): string {
  const other = ownerName[otherPerson(me)]
  if (balance === 0) return 'You are all settled up'
  return balance > 0 ? `${other} owes you` : `You owe ${other}`
}

/**
 * What each person owes for an expense that is being typed in, or null while it can't be worked out.
 * With `amounts`, `typedShare` is the share of the person who didn't pay.
 */
export function sharesFor(
  pence: number | null,
  paidBy: Person,
  split: Split,
  typedShare: number | null,
): Expense['shares'] | null {
  if (pence === null) return null
  if (split === 'equal') return splitEqually(pence, paidBy)
  if (split === 'full') return owedInFull(pence, paidBy)
  if (typedShare === null || typedShare > pence) return null
  const shares = { mel: 0, jay: 0 }
  shares[otherPerson(paidBy)] = typedShare
  shares[paidBy] = pence - typedShare
  return shares
}

/** How a saved expense was split, so it can be changed. Only the shares are saved, not the choice that made them. */
export function splitOf({ pence, paidBy, shares }: Expense): Split {
  const owed = shares[otherPerson(paidBy)]
  if (owed === splitEqually(pence, paidBy)[otherPerson(paidBy)]) return 'equal'
  return owed === pence ? 'full' : 'amounts'
}

/** The entries of one group, or of Home when there is no id. */
export const inGroup = (entries: MoneyEntry[], id: string | undefined) => entries.filter((entry) => entry.group === id)

const lower = (text: string) => text.toLocaleLowerCase('en-GB')

/** Whose entries to list, by who added them. */
export type AddedBy = Person | 'anyone'

/** The entries to list. With something typed in the search, only expenses can match, as a payment has no name. */
export function matching(entries: MoneyEntry[], search: string, addedBy: AddedBy): MoneyEntry[] {
  const wanted = lower(search.trim())
  return entries.filter(
    (entry) =>
      (addedBy === 'anyone' || entry.addedBy === addedBy) &&
      (!wanted || (entry.kind === 'expense' && lower(entry.title).includes(wanted))),
  )
}

export interface EntryWords {
  /** Whose money it was: their colour and initial go in the row's circle. */
  payer: Person
  title: string
  /** "Jay paid · Mon 28". The month is the heading the row sits under. */
  detail: string
  amount: string
  /** Who owes what for it, under the amount. A payment has none: its amount is the whole story. */
  share?: string
  /** Who is owed that share, or null when nobody is. */
  owed: Person | null
}

/** One row of the list, in words. */
export function entryWords(entry: MoneyEntry, me: Person): EntryWords {
  const day = format(fromIso(entry.date), { weekday: 'short', day: 'numeric' })
  const { currency } = entry
  const amount = formatPence(entry.pence, currency)
  if (entry.kind === 'payment') {
    const title = `${ownerName[entry.from]} paid ${ownerName[otherPerson(entry.from)]}`
    return { payer: entry.from, title, detail: `Payment · ${day}`, amount, owed: null }
  }
  const effect = effectFor(entry, me)
  const share =
    effect === 0
      ? 'Nothing owed'
      : effect > 0
        ? `${ownerName[otherPerson(me)]} owes ${formatPence(effect, currency)}`
        : `You owe ${formatPence(effect, currency)}`
  return {
    payer: entry.paidBy,
    title: entry.title,
    detail: `${ownerName[entry.paidBy]} paid · ${day}`,
    amount,
    share,
    owed: whoIsOwed(effect, me),
  }
}
