import { createClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { personFrom, storedName, type Person } from '@/shared/people'
import { parseCalendars, parseGoogleStatus, type CalendarList, type GoogleStatus } from './google'
import { EMPTY, isFields, parseHub } from './parse'
import { outcomeOf, type Answer } from './outcome'
import {
  aheadOfItsGroup,
  changesBetween,
  fromRow,
  queueWith,
  queueWithout,
  rowToSend,
  sameOutcome,
  settingsFromRow,
  withAddedBy,
  withChanges,
  type Change,
  type Table,
} from './rows'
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
/** Longer than an ordinary save takes. A change still on its way after this is held up. */
const SLOW_MS = 1000
const TABLES: Table[] = ['todos', 'plans', 'groups', 'money']
/** The wall never asks for these, and they are never sent live. */
const PRIVATE: Table[] = ['groups', 'money']

export type Role = Person | 'wall'
const roleFrom = (value: unknown): Role | null => (value === 'wall' ? value : personFrom(value))

export type AuthState =
  | { status: 'local' }
  | { status: 'loading' }
  /**
   * `cutOff`: the password was accepted, but the connection dropped before we knew whose account it is.
   * `deleted`: the account has just been deleted, so the page can say it worked.
   */
  | { status: 'signedOut'; cutOff?: true; deleted?: true }
  /** Signed in, with no role yet. `allowed` is the one role this account may take, if any. */
  | { status: 'needsRole'; allowed: Role | null }
  | { status: 'ready'; role: Role }

export interface SyncState {
  /** Changes made on this device that have not reached the database yet. */
  waiting: number
  /**
   * Whether sending them is stuck: there is no connection, or a send failed or is slow. It stays true until they
   * are all sent. An ordinary save never sets it, so a screen can leave out one that is over in a blink.
   */
  heldUp: boolean
  /** Set when the database refused a change, which was then undone here. */
  problem: string | null
  /** How many changes it has refused since the app opened, so the phone can say so each time. */
  refused: number
}
export const UNDONE = 'A change couldn’t be saved, so it was undone.'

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

let pending: Change[] = cloud ? readPending() : []
const copy = read(DATA_KEY)
/* A full phone can have kept a change in the queue but not in the copy, so what is waiting goes back on top. */
let data = withChanges(parseHub(copy), pending)
/*
 * Whether Money here is the household's, and not just empty for want of a first fetch. A copy from before there
 * were groups says nothing about which currency an amount is in, and changing one of those could save yen as
 * pounds, so it isn't used. The copy leaves `groups` out until Money has been fetched, so a restart still knows.
 */
let moneyKnown = !cloud || !!copy?.includes('"groups":')
if (!moneyKnown) data = { ...data, groups: [], money: [] }
let me = read(ME_KEY)
let auth: AuthState = cloud ? { status: 'loading' } : { status: 'local' }
let sync: SyncState = { waiting: pending.length, heldUp: false, problem: null, refused: 0 }
let userId: string | null | undefined
let email: string | null = null
let google: GoogleStatus | null = null
/** Whether the other person has no account here, so deleting this one deletes everything. Null until fetched. */
let alone: boolean | null = null

const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function setData(next: HubData) {
  data = next
  const saved = write(DATA_KEY, JSON.stringify(moneyKnown ? data : { ...data, groups: undefined }))
  tell()
  return saved
}
function setAuth(next: AuthState) {
  auth = next
  tell()
}
const keepPending = (next: Change[]) => write(PENDING_KEY, JSON.stringify(next))
function showPending(next: Change[], problem = sync.problem, refused = sync.refused) {
  pending = next
  sync = { waiting: pending.length, heldUp: sync.heldUp && pending.length > 0, problem, refused }
  tell()
}
function holdUp() {
  /* Signing out while a change is on its way leaves nothing waiting. */
  sync = { ...sync, heldUp: pending.length > 0 }
  tell()
}
function setPending(...next: Parameters<typeof showPending>) {
  keepPending(next[0])
  showPending(...next)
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

/*
 * A fetch reads the database at one moment and answers later. Anything that lands in between (our own
 * change being saved, or one from the other phone arriving live) may be missing from what it brings
 * back, so each fetch on its way keeps a list of them and puts them back on top when it answers.
 */
const landing = new Set<Change[]>()
const landed = (change: Change) => landing.forEach((list) => list.push(change))

const PAGE = 1000
/**
 * The database hands over at most 1000 rows at a time, and a year of two calendars can be more.
 *
 * Each page starts after the last id of the one before. Counting rows instead would show a plan twice, or miss
 * one, whenever the sync or the other phone added or deleted a row between two pages.
 */
async function everyRow(client: NonNullable<typeof cloud>, table: Table): Promise<unknown[] | null> {
  const rows: { id: string }[] = []
  let more = true
  while (more) {
    const all = client.from(table).select('*')
    const last = rows.at(-1)
    const { data: page, error } = await (last ? all.gt('id', last.id) : all).order('id').limit(PAGE)
    if (error) return null
    const found: { id: string }[] = page ?? []
    rows.push(...found)
    more = found.length === PAGE
  }
  return rows
}

/* Two fetches can be on their way at once. Each has a number, so an older one that answers last is not shown. */
let fetches = 0
let shown = 0

/**
 * Fetches everything this account may see, then puts what landed meanwhile and unsent changes on top.
 * Returns false only if it failed and is worth trying again.
 */
async function loadAll(): Promise<boolean> {
  if (!cloud || auth.status !== 'ready') return true
  const client = cloud
  const turn = ++fetches
  const asked = userId
  const meanwhile: Change[] = []
  landing.add(meanwhile)
  try {
    const seesMoney = auth.role !== 'wall'
    const money = seesMoney ? everyRow(client, 'money') : null
    const tables = TABLES.filter((table) => seesMoney || !PRIVATE.includes(table))
    const [settings, members, ...lists] = await Promise.all([
      cloud.from('settings').select('*').maybeSingle(),
      /* Who is who, to say which of you added a money entry. */
      seesMoney ? cloud.from('members').select('user_id, role, test') : { data: [], error: null },
      ...tables.map(async (table) => {
        if (table === 'money') return { table, rows: await money }
        /* After the entries, so none can arrive without the group it is in. */
        if (table === 'groups') await money
        return { table, rows: await everyRow(client, table) }
      }),
    ])
    /* Signed out while the fetch was on its way: nothing of the household's goes back on the device. */
    if (userId !== asked) return true
    if (settings.error || members.error) return false
    let next: HubData = { ...EMPTY, settings: settingsFromRow(settings.data) ?? data.settings }
    for (const { table, rows } of lists) {
      if (!rows) return false
      const known = table === 'money' ? withAddedBy(rows, members.data) : rows
      next = { ...next, [table]: known.flatMap((row) => fromRow[table](row) ?? []) }
    }
    if (turn < shown) return true
    shown = turn
    moneyKnown = true
    alone = isAlone(members.data, asked)
    /* Read `pending` only now: it may have changed while the fetch was on its way. */
    setData(withChanges(next, [...meanwhile, ...pending]))
    return true
  } finally {
    landing.delete(meanwhile)
  }
}

/** Throwaway test accounts play a person too, and don't count as one. */
const isAlone = (members: unknown, mine: unknown) =>
  Array.isArray(members) &&
  !members.some((one) => isFields(one) && personFrom(one.role) && one.test !== true && one.user_id !== mine)

let channel: ReturnType<NonNullable<typeof cloud>['channel']> | null = null

/*
 * A change stays in the queue until the database has answered, so one that is already saved there still looks
 * unsent. What the other phone does to the same item meanwhile may be newer than ours, and there is no telling.
 * Ours must win if it is still on its way, so theirs is left out for now, and once the queue is empty
 * everything is fetched again. Our own change coming back says nothing new, so it costs no fetch.
 */
let mayBeBehind = false
function waitingFor(theirs: Change): boolean {
  const ours = pending.find((change) => change.table === theirs.table && change.id === theirs.id)
  if (ours && !sameOutcome(ours, theirs)) mayBeBehind = true
  return !!ours
}

function listen() {
  if (!cloud || channel) return
  let joinedBefore = false
  const live = cloud.channel('hub')
  /* Money and its groups are not sent live at all, because deletes would reach the wall too. They arrive with loadAll. */
  for (const table of TABLES.filter((t) => !PRIVATE.includes(t))) {
    live.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
      const row: Record<string, unknown> = payload.eventType === 'DELETE' ? payload.old : payload.new
      const id = row.id
      if (typeof id !== 'string') return
      const change: Change =
        payload.eventType === 'DELETE' ? { table, kind: 'delete', id } : { table, kind: 'save', id, row }
      /* A change of our own is still on its way for this item, so ours wins for now. */
      if (waitingFor(change)) return
      landed(change)
      setData(withChanges(data, [change]))
    })
  }
  live.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'settings' }, (payload) => {
    const change: Change = { table: 'settings', kind: 'save', id: 'settings', row: payload.new }
    if (waitingFor(change)) return
    const settings = settingsFromRow(payload.new)
    if (!settings) return
    landed(change)
    setData({ ...data, settings })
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

/* ------------------------------------------------------------------------------------------------
 * Google Calendar. The server does the syncing; phones only ask it to, and show how it is going.
 * ---------------------------------------------------------------------------------------------- */
async function loadGoogle() {
  if (!cloud || auth.status !== 'ready' || auth.role === 'wall') return
  const asked = userId
  const { data: row, error } = await cloud.from('google_status').select('*').maybeSingle()
  if (error || userId !== asked) return
  google = parseGoogleStatus(row)
  tell()
}

/** Returns null if it failed. */
async function askGoogle(action: string, values: Record<string, string> = {}): Promise<unknown> {
  if (!cloud) return null
  const { data: answer, error } = await cloud.functions.invoke<unknown>('google', { body: { action, ...values } })
  return error ? null : answer
}

/** Syncs now instead of at the next regular time, so a change shows in Google within seconds. */
async function syncGoogle() {
  /* A plan that was waiting can be sent before we know whether Google is connected. */
  if (!google) await loadGoogle()
  if (!google?.ready) return
  await askGoogle('sync')
  await loadGoogle()
}

let sending = false
let retry: ReturnType<typeof setTimeout> | undefined

/** The database's code for a row that points at one that isn't there. */
const NO_SUCH_GROUP = '23503'
const NO_ANSWER: Answer = { status: 0, error: { code: '' } }

async function send(client: NonNullable<typeof cloud>, change: Change): Promise<Answer> {
  try {
    if (change.kind === 'delete') {
      const removed = await client.from(change.table).delete().eq('id', change.id).select('id')
      if (removed.error || removed.data.length > 0) return { status: removed.status, error: removed.error }
      /* Nothing was removed. If it was already gone that's fine, but if it's still there the row rules kept it. */
      const still = await client.from(change.table).select('id').eq('id', change.id)
      if (still.error) return { status: still.status, error: still.error }
      return { status: still.status, error: null, rows: still.data.length > 0 ? 0 : undefined }
    }
    /* Ask for the saved row back: the row rules can turn a save away by saving nothing, with no error. */
    const saved =
      change.table === 'settings'
        ? await client.from('settings').update(change.row).eq('id', true).select('id')
        : await client.from(change.table).upsert(rowToSend(change)).select('id')
    return { status: saved.status, error: saved.error, rows: saved.data?.length ?? 0 }
  } catch {
    return NO_ANSWER
  }
}

function tryLater() {
  clearTimeout(retry)
  retry = setTimeout(() => void flush(), RETRY_MS)
}

/** Sends waiting changes in order. A lost connection pauses it; a refusal drops that one change. */
async function flush() {
  if (!cloud || sending || auth.status !== 'ready') return
  sending = true
  clearTimeout(retry)
  let refused = false
  let plansSent = false
  try {
    for (let next = pending[0]; next; next = pending[0]) {
      /* Timed for each change, so several quick ones in a row are never taken for a slow one. */
      const slow = setTimeout(holdUp, navigator.onLine ? SLOW_MS : 0)
      const answer = await send(cloud, next)
      clearTimeout(slow)
      /* The other phone deleted the group before this reached the database. The entry is kept, in Home. */
      if (answer.error?.code === NO_SUCH_GROUP && next.table === 'money' && next.kind === 'save') {
        const home: Change = { ...next, row: { ...next.row, group_id: null } }
        setPending(
          pending.map((change) => (change === next ? home : change)),
          'A group was deleted on the other phone, so what you added to it is now in Home.',
        )
        refused = true
        continue
      }
      const outcome = outcomeOf(answer)
      if (outcome === 'retry') {
        holdUp()
        tryLater()
        break
      }
      if (outcome === 'refused') refused = true
      else {
        /* A fetch on its way may have read the database after this was saved, and after a newer change too. */
        if (landing.size > 0) mayBeBehind = true
        landed(next)
        if (next.table === 'plans') plansSent = true
      }
      /* Remove exactly what was sent. A newer edit to the same item, made meanwhile, stays to be sent. */
      if (outcome === 'refused') setPending(queueWithout(pending, next), UNDONE, sync.refused + 1)
      else setPending(queueWithout(pending, next))
    }
  } finally {
    sending = false
  }
  const caughtUp = mayBeBehind && pending.length === 0
  if (caughtUp) mayBeBehind = false
  /* Fetch again so a refused change is undone on screen too, and a change that was left out is shown. */
  if ((refused || caughtUp) && !(await loadAll())) {
    mayBeBehind = true
    tryLater()
  }
  if (plansSent) void syncGoogle()
}

/** The role the household has allowed this account, read fresh in case it was set after sign-in. */
async function allowedRole(client: NonNullable<typeof cloud>): Promise<Role | null> {
  const { data } = await client.auth.getUser()
  return roleFrom(data.user?.app_metadata.home_role)
}

async function findRole() {
  if (!cloud || !userId) return
  const asked = userId
  /*
   * Open at once as who we were last time, with the copy saved here, instead of a blank screen until the
   * database answers. The answer below still decides, and the row rules check every request either way.
   */
  const last = roleFrom(read(ROLE_KEY))
  if (auth.status === 'loading' && last) setAuth({ status: 'ready', role: last })
  const { data: row, error } = await cloud.from('members').select('role').eq('user_id', userId).maybeSingle()
  /* Signed out while waiting: the answer is about someone who has left. */
  if (userId !== asked) return
  /* Offline at start-up: carry on as who we were last time, with the copy saved here. */
  const role = roleFrom(error ? read(ROLE_KEY) : row?.role)
  if (!role) {
    if (error) return setAuth({ status: 'signedOut', cutOff: true })
    /* Perhaps the account was deleted on another device. What this one kept goes too. */
    forgetHousehold()
    const allowed = await allowedRole(cloud)
    if (userId === asked) setAuth({ status: 'needsRole', allowed })
    return
  }
  write(ROLE_KEY, role)
  setAuth({ status: 'ready', role })
  listen()
  await Promise.all([loadAll(), loadGoogle()])
  await flush()
}

/** Nothing of the household's stays on the device. */
function forgetHousehold() {
  google = null
  alone = null
  write(ROLE_KEY, null)
  setPending([], null)
  mayBeBehind = false
  moneyKnown = false
  setData(EMPTY)
}

function onSession(next: string | null, address: string | null) {
  email = address
  if (next === userId) {
    if (auth.status !== 'signedOut' || !next) return
    /* Cut off last time, and they have signed in again. The message goes while we ask, and returns if that fails. */
    setAuth({ status: 'signedOut' })
    return void findRole()
  }
  userId = next
  stopListening()
  if (!next) {
    forgetHousehold()
    return setAuth({ status: 'signedOut' })
  }
  void findRole()
}

if (cloud) {
  /* Supabase asks that nothing be awaited inside this callback, hence the timeout. */
  cloud.auth.onAuthStateChange((_event, session) =>
    setTimeout(() => onSession(session?.user.id ?? null, session?.user.email ?? null), 0),
  )
  const catchUp = () => void (auth.status === 'signedOut' ? findRole() : flush().then(loadAll).then(loadGoogle))
  addEventListener('online', catchUp)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) catchUp()
  })
}

/* ------------------------------------------------------------------------------------------------
 * What the rest of the app uses
 * ---------------------------------------------------------------------------------------------- */

/**
 * Returns false if the change could not be kept, so the screen can say so. With an online account, nothing has
 * changed then. Without one, the change shows until the app is closed.
 */
export function updateHub(change: (old: HubData) => HubData): boolean {
  if (!cloud) return setData(change(data))
  if (auth.status !== 'ready' || auth.role === 'wall') return false
  const before = data
  const after = change(before)
  const changes = changesBetween(before, after)
  if (changes.length === 0) {
    setData(after)
    return true
  }
  const queue = queueWith(pending, changes)
  /* The queue is all that protects a change until it is sent, so one the queue can't hold isn't made at all. */
  if (aheadOfItsGroup(queue, changes) || !keepPending(queue)) return false
  setData(after)
  showPending(queue, null)
  void flush()
  return true
}

/** `select` must return a stored part, such as `(d) => d.todos`, not a new list each time. */
export function useHub<T>(select: (data: HubData) => T): T {
  return useSyncExternalStore(subscribe, () => select(data))
}

/** False until Money has been fetched for the first time. What is in it before then says nothing. */
export const useMoneyKnown = () => useSyncExternalStore(subscribe, () => moneyKnown)

export const useAuth = () => useSyncExternalStore(subscribe, () => auth)
/** The address of the account signed in on this device, to show before a choice that can't be undone. */
export const useEmail = () => useSyncExternalStore(subscribe, () => email)
/** True when nobody else is left, so deleting this account deletes everything. Null until it is known. */
export const useAlone = () => useSyncExternalStore(subscribe, () => alone)
export const useSync = () => useSyncExternalStore(subscribe, () => sync)

/** Null until it is known, and always without an online account. */
export const useGoogle = () => useSyncExternalStore(subscribe, () => google)

/** Google's page for agreeing to connect. Null if it couldn't be started. */
export async function googleConnectUrl(): Promise<string | null> {
  const answer = await askGoogle('connect')
  const page: unknown = isFields(answer) ? answer.url : null
  return typeof page === 'string' && page.startsWith('https://accounts.google.com/') ? page : null
}
export const googleCalendars = async (): Promise<CalendarList | null> => parseCalendars(await askGoogle('calendars'))
/** These two say whether it worked. */
export async function chooseCalendars(picked: Record<Person, string>): Promise<boolean> {
  const answer = await askGoogle('choose', { [storedName.mel]: picked.mel, [storedName.jay]: picked.jay })
  await loadGoogle()
  return answer !== null
}
export async function disconnectGoogle(): Promise<boolean> {
  const answer = await askGoogle('disconnect')
  await loadGoogle()
  return answer !== null
}

const QUOTE_WAIT_MS = 15_000 // 15 sec

/**
 * What the server function for the quote of the day answers, not yet checked. Null if it failed or took too
 * long, and with no account to ask as. Every call may spend some of a small allowance: see `live/quote.ts`.
 */
export async function askQuote(): Promise<unknown> {
  if (!cloud || auth.status !== 'ready') return null
  const { data: answer, error } = await cloud.functions.invoke<unknown>('quote', { timeout: QUOTE_WAIT_MS })
  return error ? null : answer
}

/** Who is holding this phone: their account's role, or the choice made on this device when offline-only. */
export function useMe(): Person | null {
  const state = useAuth()
  const chosen = useSyncExternalStore(subscribe, () => me)
  if (state.status === 'ready') return state.role === 'wall' ? null : state.role
  return state.status === 'local' ? personFrom(chosen) : null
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

/** Sends anything still waiting first. Changes that can't be sent are lost; `useSync` says how many. */
export async function signOut() {
  await flush()
  await cloud?.auth.signOut({ scope: 'local' })
}

const NOT_DELETED: Record<string, string> = {
  busy: 'Google Calendar is updating. Try again in a minute.',
  changed: 'Who is in the hub has changed. Read what will be deleted, then try again.',
}

/**
 * Deletes this account for good, after checking the password, and clears this device. `everything` is what the
 * person was told: whether all the household's data goes with it. The server stops if that is no longer so.
 * Returns a message to show if it failed.
 */
export async function deleteAccount(password: string, everything: boolean): Promise<string | null> {
  if (!cloud) return null
  const wrong = await signIn(email ?? '', password)
  if (wrong) return wrong
  /* What is shared stays for the other person, so what was added offline has to reach it. */
  await flush()
  if (!everything && pending.length > 0)
    return 'Some changes haven’t been sent yet. Check the connection and try again.'
  const { data: answer, error } = await cloud.functions.invoke<unknown>('account', {
    body: { action: 'delete', everything },
  })
  if (error || !isFields(answer) || answer.done !== true) {
    const reason = isFields(answer) ? String(answer.reason) : ''
    if (reason === 'changed') await loadAll()
    return NOT_DELETED[reason] ?? 'Couldn’t delete your account. Check the connection and try again.'
  }
  /* Not left to signing out, which asks a server that no longer knows this account. */
  onSession(null, null)
  setAuth({ status: 'signedOut', deleted: true })
  await cloud.auth.signOut({ scope: 'local' })
  return null
}

/** Says once which person, or the wall, this account is. Returns a message to show if it failed. */
export async function claimRole(role: Role): Promise<string | null> {
  if (!cloud) return null
  const { error } = await cloud.rpc('claim_role', { wanted: role === 'wall' ? role : storedName[role] })
  if (error)
    return error.code === '23505'
      ? 'Another account already has that one.'
      : error.code === '42501'
        ? 'This account isn’t allowed that one.'
        : 'Couldn’t set that up. Try again.'
  await findRole()
  return null
}

/** Works on plain home Wi-Fi addresses too, where `crypto.randomUUID` is switched off. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
