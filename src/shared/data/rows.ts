import { storedName } from '@/shared/people'
import { EMPTY, isFields, parseGroup, parseMoney, parsePlan, parseSettings, parseTodo, type Fields } from './parse'
import type { Group, HubData, MoneyEntry, Plan, Settings, Todo } from './types'

/**
 * Translates between the app's items and database rows, and works out what changed. Rows name people as the
 * database does, those waiting to be sent included: see `storedName`.
 */
export type Table = 'todos' | 'plans' | 'groups' | 'money'

const time = (value: unknown) => (typeof value === 'string' ? Date.parse(value) : undefined)
const iso = (ms: number) => new Date(ms).toISOString()
const orUndefined = (value: unknown) => value ?? undefined

export const todoToRow = (t: Todo) => ({
  id: t.id,
  list: t.list === 'shopping' ? t.list : storedName[t.list],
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
  owner: storedName[p.owner],
  title: p.title,
  date: p.date,
  start_min: p.start ?? null,
  end_min: p.end ?? null,
  /* The database ignores these two from a phone. They are sent so the phone's own copy keeps them. */
  tentative: p.tentative ?? false,
  google: p.google ?? null,
})
export const planFromRow = (row: unknown): Plan | null =>
  isFields(row) ? parsePlan({ ...row, start: orUndefined(row.start_min), end: orUndefined(row.end_min) }) : null

export const groupToRow = (g: Group) => ({
  id: g.id,
  name: g.name,
  currency: g.currency,
  created_at: iso(g.createdAt),
})
export const groupFromRow = (row: unknown): Group | null =>
  isFields(row) ? parseGroup({ ...row, createdAt: time(row.created_at) }) : null

export const moneyToRow = (m: MoneyEntry) => ({
  id: m.id,
  kind: m.kind,
  date: m.date,
  pence: m.pence,
  created_at: iso(m.createdAt),
  title: m.kind === 'expense' ? m.title : null,
  paid_by: m.kind === 'expense' ? storedName[m.paidBy] : null,
  share_meldee: m.kind === 'expense' ? m.shares.mel : null,
  share_jaye: m.kind === 'expense' ? m.shares.jay : null,
  from_person: m.kind === 'payment' ? storedName[m.from] : null,
  group_id: m.group ?? null,
  currency: m.currency,
  category: m.kind === 'expense' ? (m.category ?? null) : null,
  /* Not a column: see `rowToSend`. It is here so an entry still waiting to be sent keeps it. */
  added_by: m.addedBy ? storedName[m.addedBy] : null,
})
export const moneyFromRow = (row: unknown): MoneyEntry | null =>
  isFields(row)
    ? parseMoney({
        ...row,
        createdAt: time(row.created_at),
        paidBy: row.paid_by,
        from: row.from_person,
        addedBy: row.added_by,
        group: row.group_id,
        shares: { mel: row.share_meldee, jay: row.share_jaye },
      })
    : null

export const settingsToRow = (s: Settings) => ({ wall_times: s.wallTimes, wake_minutes: s.wakeMinutes })
export const settingsFromRow = (row: unknown): Settings | null =>
  isFields(row) ? parseSettings({ wallTimes: row.wall_times, wakeMinutes: row.wake_minutes }) : null

export const fromRow: { [T in Table]: (row: unknown) => HubData[T][number] | null } = {
  todos: todoFromRow,
  plans: planFromRow,
  groups: groupFromRow,
  money: moneyFromRow,
}

/** One change waiting to reach the database. Plain data, so it survives a restart. */
export type Change = (
  | { table: Table; kind: 'save'; id: string; row: Fields }
  /* `row` is from a save that was still waiting: see `queueWith`. */
  | { table: Table; kind: 'delete'; id: string; row?: Fields }
  | { table: 'settings'; kind: 'save'; id: 'settings'; row: Fields }
) & {
  /** Only on a group the database hasn't got yet, and kept until it is sent. */
  isNew?: true
}

/**
 * The row as the database takes it. It notes by itself which account added a money entry, in `created_by`,
 * so `added_by` stays here.
 */
export function rowToSend({ table, row }: Extract<Change, { kind: 'save' }>): Fields {
  if (table !== 'money') return row
  const { added_by: _ours, ...columns } = row
  return columns
}

/** Money rows from the database, with the account that added each one turned into a person. */
export function withAddedBy(rows: unknown[], members: unknown): unknown[] {
  const known = Array.isArray(members) ? members.filter(isFields) : []
  const roles = new Map(known.map((member) => [member.user_id, member.role]))
  return rows.map((row) => (isFields(row) ? { ...row, added_by: roles.get(row.created_by) } : row))
}

/** Plain data from a `toRow`, so a deep comparison is enough. Key order does not matter. */
export function sameRow(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameRow(item, b[i]))
  }
  if (!isFields(a) || !isFields(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => key in b && sameRow(a[key], b[key]))
}

function changesIn<T extends { id: string }>(
  table: Table,
  before: T[],
  after: T[],
  toRow: (item: T) => Fields,
): Change[] {
  if (before === after) return []
  const old = new Map(before.map((item) => [item.id, item]))
  const kept = new Set(after.map((item) => item.id))
  /* The same object is the quick answer. A copy with the same values is unchanged too, so a screen that
   * rebuilds a list can't send every item again and overwrite newer edits from the other phone. */
  const changed = (item: T) => {
    const was = old.get(item.id)
    return was !== item && (was === undefined || !sameRow(toRow(was), toRow(item)))
  }
  return [
    ...after.filter(changed).map((item): Change => ({ table, kind: 'save', id: item.id, row: toRow(item) })),
    ...before.filter((item) => !kept.has(item.id)).map((item): Change => ({ table, kind: 'delete', id: item.id })),
  ]
}

/**
 * Money changes, without a category this phone never knew of: the other phone may have chosen one since, and
 * sending an empty one would wipe it. Undoing a choice still sends the empty one.
 */
function moneyChanges(before: MoneyEntry[], after: MoneyEntry[]): Change[] {
  const had = new Set(before.flatMap((m) => (m.kind === 'expense' && m.category ? [m.id] : [])))
  return changesIn('money', before, after, moneyToRow).map((change) => {
    if (change.kind === 'delete' || change.row.category !== null || had.has(change.id)) return change
    const { category: _unknown, ...row } = change.row
    return { table: 'money', kind: 'save', id: change.id, row }
  })
}

/** What to send after a screen changed the data: only items whose saved values differ. */
export function changesBetween(before: HubData, after: HubData): Change[] {
  const settings = settingsToRow(after.settings)
  const groups = changesIn('groups', before.groups, after.groups, groupToRow)
  const hadGroup = new Set(before.groups.map((group) => group.id))
  const settingsChanged = before.settings !== after.settings && !sameRow(settingsToRow(before.settings), settings)
  return [
    ...changesIn('todos', before.todos, after.todos, todoToRow),
    ...changesIn('plans', before.plans, after.plans, planToRow),
    /* The database wants a group before anything in it, and nothing in it before it goes. */
    ...groups
      .filter((change) => change.kind === 'save')
      .map((change): Change => (hadGroup.has(change.id) ? change : { ...change, isNew: true })),
    ...moneyChanges(before.money, after.money),
    ...groups.filter((change) => change.kind === 'delete'),
    ...(settingsChanged ? [{ table: 'settings', kind: 'save', id: 'settings', row: settings } as const] : []),
  ]
}

const sameItem = (a: Change, b: Change) => a.table === b.table && a.id === b.id

/**
 * Adds new changes to the waiting queue. A newer change to an item replaces an older one still waiting.
 * A save takes the older one's place, so a new group renamed offline is still sent before its expenses.
 * It also keeps any column only the older one had, such as a category taken away, which the newer one leaves out.
 * A delete goes last, after the deletes of what was in it. It keeps the older one's row, in case it is undone.
 */
export const queueWith = (queue: Change[], changes: Change[]): Change[] =>
  changes.reduce((waiting, change) => {
    const place = waiting.findIndex((old) => sameItem(change, old))
    const old = waiting[place]
    if (change.kind === 'delete') {
      const others = waiting.filter((one) => !sameItem(change, one))
      return [...others, old ? { ...change, row: old.row, isNew: old.isNew } : change]
    }
    if (!old) return [...waiting, change]
    return waiting.with(place, { ...change, row: { ...old.row, ...change.row }, isNew: old.isNew })
  }, queue)

/**
 * Whether any of these changes, now in the queue, puts a money entry in a new group that is sent after it. An
 * entry keeps its place when it is saved again, so this happens when its group was made in between. The database
 * would turn the entry away.
 */
export const aheadOfItsGroup = (queue: Change[], changes: Change[]): boolean =>
  changes.some((change) => {
    if (change.table !== 'money' || change.kind !== 'save') return false
    const place = queue.findIndex((one) => sameItem(change, one))
    return queue
      .slice(place + 1)
      .some(
        (one) => one.table === 'groups' && one.kind === 'save' && one.isNew === true && one.id === change.row.group_id,
      )
  })

/**
 * Takes one change off the queue after it was sent. It removes that exact change and nothing else:
 * if the item was edited again while the first edit was on its way, the newer edit stays to be sent.
 */
export const queueWithout = (queue: Change[], sent: Change): Change[] => queue.filter((change) => change !== sent)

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

/** Puts changes on top of data, in order. Used for fetched data, and for rows arriving live. */
export const withChanges = (data: HubData, changes: Change[]): HubData =>
  changes.reduce((to, change) => {
    if (change.table === 'settings') return { ...to, settings: settingsFromRow(change.row) ?? to.settings }
    if (change.kind === 'delete') return withRow(to, change.table, change.id, null)
    /* A waiting money change can leave out its category. That stays as the database has it. */
    const has = change.table === 'money' ? to.money.find((entry) => entry.id === change.id) : undefined
    const row = has ? { ...moneyToRow(has), ...change.row } : change.row
    return withRow(to, change.table, change.id, fromRow[change.table](row))
  }, data)

/**
 * Whether two changes leave an item looking the same here. Rows are compared as the app reads them, so a time
 * the database wrote its own way is still the same time.
 */
export const sameOutcome = (one: Change, other: Change): boolean =>
  sameRow(withChanges(EMPTY, [one]), withChanges(EMPTY, [other]))
