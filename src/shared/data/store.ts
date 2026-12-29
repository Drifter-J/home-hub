import { createClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { isPerson, type Person } from '@/shared/people'
import { EMPTY, parseHub } from './parse'
import { changesBetween, fromRow, settingsFromRow, withRow, type Change, type Table } from './rows'
import type { HubData } from './types'

/**
 * Where the hub's data lives. This is the only file that knows.
 *
 * With an online account set up, data is kept in Supabase and shared between the phones and the wall.
 * A copy stays on the device, so the app opens instantly and still reads offline; changes made offline
 * wait in a queue and are sent when the connection returns.
 *
 * Without one (or with VITE_LOCAL_ONLY=1, as the browser tests use), everything stays in this browser.
 */
const DATA_KEY = 'hub-data-v1'
const ME_KEY = 'hub-me'
const ROLE_KEY = 'hub-role'
const PENDING_KEY = 'hub-pending-v1'
const RETRY_MS = 15_000
const TABLES: Table[] = ['todos', 'plans', 'money']

export type Role = Person | 'wall'
const isRole = (value: unknown): value is Role => isPerson(value) || value === 'wall'

export type AuthState =
  | { status: 'local' }
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'needsRole' }
  | { status: 'ready'; role: Role }

export interface SyncState {
  /** Changes made on this device that have not reached the database yet. */
  waiting: number
  /** Set when the database refused a change, which was then undone here. */
  problem: string | null
}

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY
const cloud = url && key && import.meta.env.VITE_LOCAL_ONLY !== '1' ? createClient(url, key) : null

const read = (name: string) => {
  try {
    return localStorage.getItem(name)
  } catch {
    return null
  }
}
const write = (name: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(name)
    else localStorage.setItem(name, value)
    return true
  } catch {
    return false
  }
}

function readPending(): Change[] {
  try {
    const value: unknown = JSON.parse(read(PENDING_KEY) ?? '[]')
    return Array.isArray(value) ? (value as Change[]) : []
  } catch {
    return []
  }
}

let data = parseHub(read(DATA_KEY))
let me = read(ME_KEY)
let auth: AuthState = cloud ? { status: 'loading' } : { status: 'local' }
let pending: Change[] = cloud ? readPending() : []
let sync: SyncState = { waiting: pending.length, problem: null }
let userId: string | null | undefined

const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function setData(next: HubData) {
  data = next
  const saved = write(DATA_KEY, JSON.stringify(data))
  tell()
  return saved
}
function setAuth(next: AuthState) {
  auth = next
  tell()
}
function setPending(next: Change[], problem = sync.problem) {
  pending = next
  write(PENDING_KEY, JSON.stringify(pending))
  sync = { waiting: pending.length, problem }
  tell()
}

/* ------------------------------------------------------------------------------------------------
 * This browser only
 * ---------------------------------------------------------------------------------------------- */
if (!cloud) {
  addEventListener('storage', (event) => {
    if (event.key === DATA_KEY) data = parseHub(event.newValue)
    else if (event.key === ME_KEY) me = event.newValue
    else return
    tell()
  })
}

/* ------------------------------------------------------------------------------------------------
 * Shared through Supabase
 * ---------------------------------------------------------------------------------------------- */
const applyChange = (to: HubData, change: Change): HubData => {
  if (change.table === 'settings') return { ...to, settings: settingsFromRow(change.row) ?? to.settings }
  return withRow(to, change.table, change.id, change.kind === 'save' ? fromRow[change.table](change.row) : null)
}

/** Fetches everything this account may see, then puts unsent local changes back on top. */
async function loadAll() {
  if (!cloud || auth.status !== 'ready') return
  const tables = TABLES.filter((table) => table !== 'money' || auth.status !== 'ready' || auth.role !== 'wall')
  const [settings, ...lists] = await Promise.all([
    cloud.from('settings').select('*').maybeSingle(),
    ...tables.map((table) => cloud.from(table).select('*')),
  ])
  if (settings.error || lists.some((list) => list.error)) return
  let next: HubData = { ...EMPTY, settings: settingsFromRow(settings.data) ?? data.settings }
  tables.forEach((table, i) => {
    const rows: unknown[] = lists[i]?.data ?? []
    next = { ...next, [table]: rows.flatMap((row) => fromRow[table](row) ?? []) }
  })
  setData(pending.reduce(applyChange, next))
}

let channel: ReturnType<NonNullable<typeof cloud>['channel']> | null = null

function listen() {
  if (!cloud || channel) return
  let joinedBefore = false
  const live = cloud.channel('hub')
  for (const table of TABLES) {
    live.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
      const row: Record<string, unknown> = payload.eventType === 'DELETE' ? payload.old : payload.new
      const id = row.id
      if (typeof id !== 'string') return
      /* A change of our own is still on its way for this item, so ours wins for now. */
      if (pending.some((change) => change.table === table && change.id === id)) return
      setData(withRow(data, table, id, payload.eventType === 'DELETE' ? null : fromRow[table](row)))
    })
  }
  live.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'settings' }, (payload) => {
    if (pending.some((change) => change.table === 'settings')) return
    const settings = settingsFromRow(payload.new)
    if (settings) setData({ ...data, settings })
  })
  channel = live.subscribe((status) => {
    if (status !== 'SUBSCRIBED') return
    /* After a dropped connection, changes may have been missed, so fetch everything again. */
    if (joinedBefore) void loadAll()
    joinedBefore = true
  })
}

function stopListening() {
  if (cloud && channel) void cloud.removeChannel(channel)
  channel = null
}

let sending = false
let retry: ReturnType<typeof setTimeout> | undefined

async function send(change: Change) {
  if (!cloud) return null
  if (change.table === 'settings') return (await cloud.from('settings').update(change.row).eq('id', true)).error
  if (change.kind === 'delete') return (await cloud.from(change.table).delete().eq('id', change.id)).error
  return (await cloud.from(change.table).upsert(change.row)).error
}

/** Sends waiting changes in order. A lost connection pauses it; a refusal drops that one change. */
async function flush() {
  if (!cloud || sending || auth.status !== 'ready') return
  sending = true
  clearTimeout(retry)
  let refused = false
  try {
    for (let next = pending[0]; next; next = pending[0]) {
      const error = await send(next).catch((thrown: unknown) => ({ code: '', message: String(thrown) }))
      /* The database answers with a code. No code means the request never got there. */
      if (error && !error.code) {
        retry = setTimeout(() => void flush(), RETRY_MS)
        return
      }
      if (error) refused = true
      setPending(pending.slice(1), error ? 'A change couldn’t be saved, so it was undone.' : sync.problem)
    }
  } finally {
    sending = false
  }
  if (refused) await loadAll()
}

async function findRole() {
  if (!cloud || !userId) return
  const { data: row, error } = await cloud.from('members').select('role').eq('user_id', userId).maybeSingle()
  /* Offline at start-up: carry on as who we were last time, with the copy saved here. */
  const role: unknown = error ? read(ROLE_KEY) : row?.role
  if (!isRole(role)) return setAuth({ status: error ? 'signedOut' : 'needsRole' })
  write(ROLE_KEY, role)
  setAuth({ status: 'ready', role })
  listen()
  await loadAll()
  await flush()
}

function onSession(next: string | null) {
  if (next === userId) return
  userId = next
  stopListening()
  if (!next) {
    /* Signed out: nothing of the household's stays on the device. */
    write(ROLE_KEY, null)
    setPending([], null)
    setData(EMPTY)
    return setAuth({ status: 'signedOut' })
  }
  void findRole()
}

if (cloud) {
  /* Supabase asks that nothing be awaited inside this callback, hence the timeout. */
  cloud.auth.onAuthStateChange((_event, session) => setTimeout(() => onSession(session?.user.id ?? null), 0))
  addEventListener('online', () => void flush().then(loadAll))
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void flush().then(loadAll)
  })
}

/* ------------------------------------------------------------------------------------------------
 * What the rest of the app uses
 * ---------------------------------------------------------------------------------------------- */

/** Returns false if the change could not be kept, so the screen can say so. */
export function updateHub(change: (old: HubData) => HubData): boolean {
  if (!cloud) return setData(change(data))
  if (auth.status !== 'ready' || auth.role === 'wall') return false
  const before = data
  const after = change(before)
  const changes = changesBetween(before, after)
  setData(after)
  if (changes.length === 0) return true
  /* A newer change to the same item replaces an older one still waiting. */
  const replaced = (old: Change) => changes.some((c) => c.table === old.table && c.id === old.id)
  setPending([...pending.filter((old) => !replaced(old)), ...changes], null)
  void flush()
  return true
}

/** `select` must return a stored part, such as `(d) => d.todos`, not a new list each time. */
export function useHub<T>(select: (data: HubData) => T): T {
  return useSyncExternalStore(subscribe, () => select(data))
}

export const useAuth = () => useSyncExternalStore(subscribe, () => auth)
export const useSync = () => useSyncExternalStore(subscribe, () => sync)

/** Who is holding this phone: their account's role, or the choice made on this device when offline-only. */
export function useMe(): Person | null {
  const state = useAuth()
  const chosen = useSyncExternalStore(subscribe, () => me)
  if (state.status === 'ready') return isPerson(state.role) ? state.role : null
  return state.status === 'local' && isPerson(chosen) ? chosen : null
}

/** For the offline-only version. With accounts, who you are comes from signing in. */
export function setMe(person: Person) {
  me = person
  write(ME_KEY, person)
  tell()
}

/** Returns a message to show if it failed. */
export async function signIn(email: string, password: string): Promise<string | null> {
  if (!cloud) return null
  const { error } = await cloud.auth.signInWithPassword({ email: email.trim(), password })
  if (!error) return null
  return error.status === 400
    ? 'That email or password isn’t right.'
    : 'Couldn’t sign in. Check the connection and try again.'
}

export async function signOut() {
  await cloud?.auth.signOut({ scope: 'local' })
}

/** Says once which person, or the wall, this account is. Returns a message to show if it failed. */
export async function claimRole(role: Role): Promise<string | null> {
  if (!cloud) return null
  const { error } = await cloud.rpc('claim_role', { wanted: role })
  if (error)
    return error.code === '23505' ? 'Another account already has that one.' : 'Couldn’t set that up. Try again.'
  await findRole()
  return null
}

/** Works on plain home Wi-Fi addresses too, where `crypto.randomUUID` is switched off. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
