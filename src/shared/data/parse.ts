import { isIsoDate } from '@/shared/dates'
import { ownerFrom, personFrom, storedName } from '@/shared/people'
import { isCategory, isCurrency } from './money'
import type { Group, GoogleLink, HubData, MoneyEntry, OnPeriod, Plan, Settings, Todo } from './types'

/** Saved data is checked on the way in, so one damaged item can't break the app. */
export type Fields = Record<string, unknown>

export const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
const isMinute = (value: unknown): value is number => isCount(value) && value <= 1440

const list = <T>(value: unknown, parse: (item: Fields) => T | null): T[] =>
  Array.isArray(value) ? value.flatMap((item) => (isFields(item) ? (parse(item) ?? []) : [])) : []

export function parseTodo(f: Fields): Todo | null {
  if (!isText(f.id) || !isText(f.title) || !isCount(f.createdAt)) return null
  const todoList = f.list === 'shopping' ? f.list : personFrom(f.list)
  if (!todoList) return null
  return {
    id: f.id,
    list: todoList,
    title: f.title,
    createdAt: f.createdAt,
    ...(isIsoDate(f.due) && { due: f.due }),
    ...(isCount(f.doneAt) && { doneAt: f.doneAt }),
  }
}

export function parseGroup(f: Fields): Group | null {
  if (!isText(f.id) || !isText(f.name) || !isCurrency(f.currency) || !isCount(f.createdAt)) return null
  return { id: f.id, name: f.name, currency: f.currency, createdAt: f.createdAt }
}

export function parseMoney(f: Fields): MoneyEntry | null {
  if (!isText(f.id) || !isIsoDate(f.date) || !isCount(f.pence) || f.pence === 0 || !isCount(f.createdAt)) return null
  const addedBy = personFrom(f.addedBy)
  const base = {
    id: f.id,
    date: f.date,
    pence: f.pence,
    createdAt: f.createdAt,
    ...(addedBy && { addedBy }),
    ...(isText(f.group) && { group: f.group }),
    /* The database leaves it empty on entries from before there were others. */
    currency: isCurrency(f.currency) ? f.currency : 'GBP',
  }
  if (f.kind === 'payment') {
    const from = personFrom(f.from)
    return from && { kind: 'payment', ...base, from }
  }
  const paidBy = personFrom(f.paidBy)
  if (f.kind !== 'expense' || !isText(f.title) || !paidBy || !isFields(f.shares)) return null
  const { mel = f.shares[storedName.mel], jay = f.shares[storedName.jay] } = f.shares
  if (!isCount(mel) || !isCount(jay) || mel + jay !== f.pence) return null
  return {
    kind: 'expense',
    ...base,
    title: f.title,
    paidBy,
    shares: { mel, jay },
    ...(isCategory(f.category) && { category: f.category }),
  }
}

const isGoogleLink = (value: unknown): value is GoogleLink =>
  value === 'open' || value === 'repeat' || value === 'locked'

export function parsePlan(f: Fields): Plan | null {
  const owner = ownerFrom(f.owner)
  if (!isText(f.id) || !isText(f.title) || !owner || !isIsoDate(f.date)) return null
  const base = {
    id: f.id,
    title: f.title,
    owner,
    date: f.date,
    ...(f.tentative === true && { tentative: true as const }),
    ...(isGoogleLink(f.google) && { google: f.google }),
  }
  if (f.start === undefined && f.end === undefined) return base
  return isMinute(f.start) && isMinute(f.end) && f.end > f.start ? { ...base, start: f.start, end: f.end } : null
}

/**
 * One that ends before it starts is kept. Each end is saved by itself, so someone may be halfway through
 * changing it. Settings says it is ignored, and `isWallOn` never turns the wall on for it.
 */
const period = (f: Fields): OnPeriod | null => (isMinute(f.from) && isMinute(f.to) ? { from: f.from, to: f.to } : null)

export const USUAL_WALL_TIMES: OnPeriod[] = [
  { from: 7 * 60 + 30, to: 9 * 60 },
  { from: 17 * 60 + 30, to: 19 * 60 },
]
export const DEFAULT_SETTINGS: Settings = { wallTimes: USUAL_WALL_TIMES, wakeMinutes: 10 }
export const EMPTY: HubData = { todos: [], groups: [], money: [], plans: [], settings: DEFAULT_SETTINGS }

export function parseSettings(value: unknown): Settings {
  if (!isFields(value)) return DEFAULT_SETTINGS
  return {
    /* An empty list is a real choice: the wall stays off until someone wakes it. */
    wallTimes: Array.isArray(value.wallTimes) ? list(value.wallTimes, period) : DEFAULT_SETTINGS.wallTimes,
    wakeMinutes: isCount(value.wakeMinutes) && value.wakeMinutes > 0 ? value.wakeMinutes : DEFAULT_SETTINGS.wakeMinutes,
  }
}

export function parseHub(raw: string | null): HubData {
  if (!raw) return EMPTY
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return EMPTY
  }
  if (!isFields(value)) return EMPTY
  return {
    todos: list(value.todos, parseTodo),
    groups: list(value.groups, parseGroup),
    money: list(value.money, parseMoney),
    plans: list(value.plans, parsePlan),
    settings: parseSettings(value.settings),
  }
}
