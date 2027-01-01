import { plainAmount } from '@/shared/data/money'
import { listName, shownTodos } from '@/shared/data/todos'
import type { HubData, MoneyEntry } from '@/shared/data/types'
import { clockFromMinutes, type IsoDate } from '@/shared/dates'
import { PEOPLE, ownerName, type Person } from '@/shared/people'

const moment = (ms: number) => new Date(ms).toISOString()

function moneyOut(entry: MoneyEntry, groups: Map<string, string>) {
  const { currency } = entry
  const amount = (pence: number) => plainAmount(pence, currency)
  const common = {
    date: entry.date,
    amount: amount(entry.pence),
    currency,
    group: entry.group === undefined ? 'Home' : groups.get(entry.group),
    addedBy: entry.addedBy && ownerName[entry.addedBy],
    addedAt: moment(entry.createdAt),
  }
  if (entry.kind === 'payment') return { kind: 'payment', from: ownerName[entry.from], ...common }
  return {
    kind: 'expense',
    title: entry.title,
    /* Only one that somebody chose. The rest are guesses, which aren't kept. */
    category: entry.category,
    paidBy: ownerName[entry.paidBy],
    shares: Object.fromEntries(PEOPLE.map((person) => [ownerName[person], amount(entry.shares[person])])),
    ...common,
  }
}

/**
 * Everything the hub holds about one person, as text another program can read: their own to-dos and plans, and all
 * that is shared. The other person's own to-dos and plans are theirs to export, so they are left out.
 * Written for reading too: names, amounts and times as the app shows them, not as it stores them.
 */
export function myData(data: HubData, me: Person, email: string | null, now: Date): string {
  const groups = new Map(data.groups.map((group) => [group.id, group.name]))
  const mine = {
    exportedAt: now.toISOString(),
    account: { name: ownerName[me], email: email ?? undefined },
    todos: shownTodos(data.todos, data.plans)
      .filter((todo) => todo.list === me || todo.list === 'shopping')
      .map((todo) => ({
        list: listName[todo.list],
        title: todo.title,
        due: todo.due,
        addedAt: moment(todo.createdAt),
        doneAt: todo.doneAt === undefined ? undefined : moment(todo.doneAt),
      })),
    plans: data.plans
      .filter((plan) => plan.owner === me || plan.owner === 'both')
      .map((plan) => ({
        who: ownerName[plan.owner],
        title: plan.title,
        date: plan.date,
        start: plan.start === undefined ? undefined : clockFromMinutes(plan.start),
        end: plan.end === undefined ? undefined : clockFromMinutes(plan.end),
        tentative: plan.tentative,
        inGoogleCalendar: plan.google !== undefined,
      })),
    groups: data.groups.map(({ name, currency, createdAt }) => ({ name, currency, addedAt: moment(createdAt) })),
    money: data.money.map((entry) => moneyOut(entry, groups)),
    wallScreen: {
      onTimes: data.settings.wallTimes.map(({ from, to }) => ({
        from: clockFromMinutes(from),
        until: clockFromMinutes(to),
      })),
      staysOnForMinutes: data.settings.wakeMinutes,
    },
  }
  return `${JSON.stringify(mine, null, 2)}\n`
}

/** `home-hub-jay-2027-01-14.json` */
export const myDataName = (me: Person, today: IsoDate) =>
  `home-hub-${ownerName[me].toLocaleLowerCase('en-GB')}-${today}.json`
