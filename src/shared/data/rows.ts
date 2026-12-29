import { isFields, parseMoney, parsePlan, parseSettings, parseTodo, type Fields } from './parse'
import type { HubData, MoneyEntry, Plan, Settings, Todo } from './types'

/** Translates between the app's items and database rows, and works out what changed. */
export type Table = 'todos' | 'plans' | 'money'

const time = (value: unknown) => (typeof value === 'string' ? Date.parse(value) : undefined)
const iso = (ms: number) => new Date(ms).toISOString()
const orUndefined = (value: unknown) => value ?? undefined

export const todoToRow = (t: Todo) => ({
  id: t.id,
  list: t.list,
  title: t.title,
  due: t.due ?? null,
  done_at: t.doneAt === undefined ? null : iso(t.doneAt),
  created_at: iso(t.createdAt),
})
export const todoFromRow = (row: unknown): Todo | null =>
  isFields(row)
    ? parseTodo({ ...row, due: orUndefined(row.due), doneAt: time(row.done_at), createdAt: time(row.created_at) })
    : null

export const planToRow = (p: Plan) => ({
  id: p.id,
  owner: p.owner,
  title: p.title,
  date: p.date,
  start_min: p.start ?? null,
  end_min: p.end ?? null,
})
export const planFromRow = (row: unknown): Plan | null =>
  isFields(row) ? parsePlan({ ...row, start: orUndefined(row.start_min), end: orUndefined(row.end_min) }) : null

export const moneyToRow = (m: MoneyEntry) => ({
  id: m.id,
  kind: m.kind,
  date: m.date,
  pence: m.pence,
  created_at: iso(m.createdAt),
  title: m.kind === 'expense' ? m.title : null,
  paid_by: m.kind === 'expense' ? m.paidBy : null,
  share_meldee: m.kind === 'expense' ? m.shares.meldee : null,
  share_jaye: m.kind === 'expense' ? m.shares.jaye : null,
  from_person: m.kind === 'payment' ? m.from : null,
})
export const moneyFromRow = (row: unknown): MoneyEntry | null =>
  isFields(row)
    ? parseMoney({
        ...row,
        createdAt: time(row.created_at),
        paidBy: row.paid_by,
        from: row.from_person,
        shares: { meldee: row.share_meldee, jaye: row.share_jaye },
      })
    : null

export const settingsToRow = (s: Settings) => ({ wall_times: s.wallTimes, wake_minutes: s.wakeMinutes })
export const settingsFromRow = (row: unknown): Settings | null =>
  isFields(row) ? parseSettings({ wallTimes: row.wall_times, wakeMinutes: row.wake_minutes }) : null

export const fromRow: { [T in Table]: (row: unknown) => HubData[T][number] | null } = {
  todos: todoFromRow,
  plans: planFromRow,
  money: moneyFromRow,
}

/** One change waiting to reach the database. Plain data, so it survives a restart. */
export type Change =
  | { table: Table; kind: 'save'; id: string; row: Fields }
  | { table: Table; kind: 'delete'; id: string }
  | { table: 'settings'; kind: 'save'; id: 'settings'; row: Fields }

function changesIn<T extends { id: string }>(
  table: Table,
  before: T[],
  after: T[],
  toRow: (item: T) => Fields,
): Change[] {
  if (before === after) return []
  const old = new Map(before.map((item) => [item.id, item]))
  const kept = new Set(after.map((item) => item.id))
  return [
    ...after
      .filter((item) => old.get(item.id) !== item)
      .map((item): Change => ({ table, kind: 'save', id: item.id, row: toRow(item) })),
    ...before.filter((item) => !kept.has(item.id)).map((item): Change => ({ table, kind: 'delete', id: item.id })),
  ]
}

/** What to send after a screen changed the data. Unchanged items are recognised by being the same object. */
export function changesBetween(before: HubData, after: HubData): Change[] {
  return [
    ...changesIn('todos', before.todos, after.todos, todoToRow),
    ...changesIn('plans', before.plans, after.plans, planToRow),
    ...changesIn('money', before.money, after.money, moneyToRow),
    ...(before.settings === after.settings
      ? []
      : [{ table: 'settings', kind: 'save', id: 'settings', row: settingsToRow(after.settings) } as const]),
  ]
}

/** Puts one row from the database into the data, or takes it out. */
export function withRow<T extends Table>(
  data: HubData,
  table: T,
  id: string,
  item: HubData[T][number] | null,
): HubData {
  const others = (data[table] as { id: string }[]).filter((existing) => existing.id !== id)
  return { ...data, [table]: item ? [...others, item] : others }
}
