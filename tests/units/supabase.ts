/**
 * A pretend Supabase for the unit tests, with one household in it. The app and the test must share one copy:
 *
 *     const pretend = await vi.hoisted(() => import('…/tests/units/supabase'))
 *     vi.mock('@supabase/supabase-js', () => pretend)
 *
 * Call `pretend.reset()` before each test.
 *
 * It remembers: a save or a delete changes `server.rows`, and a fetch reads them. Like the database, it keeps
 * the columns a save leaves out, notes which account added a money entry, and turns away an entry in a group
 * that isn't there and the delete of a group that still has entries. It never pages or sorts.
 */
export interface Asked {
  table: string
  verb: 'select' | 'delete' | 'update' | 'upsert'
  row?: unknown
  /** The columns the rows must match, from `.eq()`. Left out when there are none. */
  where?: Record<string, unknown>
}
export interface Answer {
  data: unknown
  error: { code?: string; status?: number } | null
  status: number
}
type Session = { user: { id: string; email?: string } } | null
type Payload = { eventType: string; new: unknown; old: unknown }

export const ok = (data: unknown): Answer => ({ data, error: null, status: 200 })
export const refused: Answer = { data: null, error: { code: '42501' }, status: 403 }
export const offline: Answer = { data: null, error: { code: '' }, status: 0 }

const fresh = () => ({
  /** What each table holds. */
  rows: { members: null, settings: null, todos: [], plans: [], groups: [], money: [] } as Record<string, unknown>,
  /** The role the household allows this account. */
  allowed: undefined as string | undefined,
  /** Set this to answer some requests differently. Return nothing to answer as usual. */
  answer: (_asked: Asked): Answer | Promise<Answer> | undefined => undefined,
  /** What the server function for Google Calendar answers. `null` is a failure. */
  google: (_action: string): unknown => ({ ok: true }),
  /** Everything the app asked that function to do, in order. */
  askedGoogle: [] as object[],
  /** What the server function that deletes an account answers. `null` is a failure. */
  account: (): unknown => ({ done: true }),
  /** Everything the app asked that function to do, in order. */
  askedAccount: [] as object[],
  /** What the server function for the quote of the day answers. `null` is a failure. */
  quote: (): unknown => null,
  /** How many times the app asked that function. */
  askedQuote: 0,
  /** Everything that was asked, in order. */
  asked: [] as Asked[],
  /** Resolves once the household's list of who may be what has answered. */
  userKnown: () => Promise.resolve(),
  /** What signing in and taking a role answer. `_wanted` is the role asked for. */
  signIn: () => Promise.resolve<Pick<Answer, 'error'>>({ error: null }),
  claim: (_wanted?: string) => Promise.resolve<Pick<Answer, 'error'>>({ error: null }),
  /** Tells the app who is signed in. */
  session: (_session: Session) => {},
  /** Sends a live update from another device. */
  live: (table: string, payload: Partial<Payload>) => handlers.get(table)?.(payload as Payload),
  /** Says how the live connection is doing. */
  connection: (_status: string) => {},
  channels: 0,
})

export const server = fresh()
export const reset = () => {
  account = undefined
  Object.assign(server, fresh())
}

const handlers = new Map<string, (payload: Payload) => void>()
/** The account signed in, which the database notes on each new money entry. */
let account: string | undefined

type Row = Record<string, unknown>
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null
const TOUCHED = [{ id: 'touched' }]
/** What the database says when a row points at one that isn't there, or is still pointed at. */
const stillLinked: Answer = { data: null, error: { code: '23503' }, status: 409 }

/**
 * Answers from `server.rows`, and changes them. Saves and deletes answer with the rows they touched, as the
 * app asks them to. A table a test has set to something other than a list is handed over as it is.
 */
export function usual({ table, verb, row, where = {} }: Asked): Answer {
  const held = server.rows[table]
  if (verb === 'update') {
    server.rows[table] = { ...(isRow(held) ? held : {}), ...(isRow(row) ? row : {}) }
    return ok(TOUCHED)
  }
  if (!Array.isArray(held)) return ok(verb === 'select' ? held : TOUCHED)
  const rows: unknown[] = held
  const matches = (one: unknown) =>
    isRow(one) && Object.entries(where).every(([column, value]) => one[column] === value)
  if (verb === 'select') return ok(Object.keys(where).length > 0 ? rows.filter(matches) : rows)
  const inGroup = (id: unknown) => (one: unknown) => isRow(one) && one.group_id === id
  if (verb === 'delete') {
    const going = rows.filter(matches)
    const money = server.rows.money
    if (
      table === 'groups' &&
      Array.isArray(money) &&
      going.some((group) => isRow(group) && money.some(inGroup(group.id)))
    )
      return stillLinked
    server.rows[table] = rows.filter((one) => !matches(one))
    return ok(going.map((one) => ({ id: isRow(one) ? one.id : undefined })))
  }
  if (!isRow(row)) return ok(TOUCHED)
  const groups = server.rows.groups
  const known = (id: unknown) => Array.isArray(groups) && groups.some((group) => isRow(group) && group.id === id)
  if (table === 'money' && typeof row.group_id === 'string' && !known(row.group_id)) return stillLinked
  const old = rows.find((one) => isRow(one) && one.id === row.id)
  const added = table === 'money' && account ? { created_by: account, ...row } : row
  server.rows[table] = old ? rows.map((one) => (one === old ? { ...old, ...row } : one)) : [...rows, added]
  return ok([{ id: row.id }])
}

/** Any chain of `.select().eq()…`, which is asked when it is awaited. */
function request(table: string) {
  const asked: Asked = { table, verb: 'select' }
  const chain: object = new Proxy(
    {},
    {
      get: (_target, name) => {
        if (name === 'then') {
          server.asked.push(asked)
          const answer = Promise.resolve(server.answer(asked) ?? usual(asked))
          return answer.then.bind(answer)
        }
        return (first: unknown, second: unknown) => {
          if (name === 'delete' || name === 'update' || name === 'upsert')
            Object.assign(asked, { verb: name, row: first })
          if (name === 'eq' && typeof first === 'string') asked.where = { ...asked.where, [first]: second }
          return chain
        }
      },
    },
  )
  return chain
}

const channel = {
  on: (_kind: string, { table }: { table: string }, handler: (payload: Payload) => void) => {
    handlers.set(table, handler)
    return channel
  },
  subscribe: (listener: (status: string) => void) => {
    server.channels += 1
    server.connection = listener
    return channel
  },
}

export const createClient = () => ({
  from: request,
  channel: () => channel,
  removeChannel: () => Promise.resolve(),
  rpc: (_name: string, { wanted }: { wanted: string }) => server.claim(wanted),
  functions: {
    invoke: (name: string, { body }: { body?: { action: string } }) => {
      if (name === 'quote') server.askedQuote += 1
      else if (body) (name === 'account' ? server.askedAccount : server.askedGoogle).push(body)
      const data = name === 'account' ? server.account() : body ? server.google(body.action) : server.quote()
      return Promise.resolve(data === null ? { data, error: { message: 'failed' } } : { data, error: null })
    },
  },
  auth: {
    onAuthStateChange: (listener: (event: string, session: Session) => void) => {
      server.session = (session) => {
        account = session?.user.id
        listener('SIGNED_IN', session)
      }
    },
    getUser: async () => {
      await server.userKnown()
      return { data: { user: { app_metadata: { home_role: server.allowed } } } }
    },
    signInWithPassword: () => server.signIn(),
    signOut: () => {
      server.session(null)
      return Promise.resolve({ error: null })
    },
  },
})
