/**
 * A pretend Supabase for the unit tests, with one household in it. The app and the test must share one copy:
 *
 *     const pretend = await vi.hoisted(() => import('…/tests/units/supabase'))
 *     vi.mock('@supabase/supabase-js', () => pretend)
 *
 * Call `pretend.reset()` before each test.
 */
export interface Asked {
  table: string
  verb: 'select' | 'delete' | 'update' | 'upsert'
  row?: unknown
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
  /** What the server function for the quote of the day answers. `null` is a failure. */
  quote: (): unknown => null,
  /** How many times the app asked that function. */
  askedQuote: 0,
  /** Everything that was asked, in order. */
  asked: [] as Asked[],
  /** Resolves once the household's list of who may be what has answered. */
  userKnown: () => Promise.resolve(),
  /** What signing in and taking a role answer. */
  signIn: () => Promise.resolve<Pick<Answer, 'error'>>({ error: null }),
  claim: () => Promise.resolve<Pick<Answer, 'error'>>({ error: null }),
  /** Tells the app who is signed in. */
  session: (_session: Session) => {},
  /** Sends a live update from another device. */
  live: (table: string, payload: Partial<Payload>) => handlers.get(table)?.(payload as Payload),
  /** Says how the live connection is doing. */
  connection: (_status: string) => {},
  channels: 0,
})

export const server = fresh()
export const reset = () => void Object.assign(server, fresh())

const handlers = new Map<string, (payload: Payload) => void>()

/** Saves and deletes answer with the rows they touched, as the app asks them to. */
const usual = ({ table, verb }: Asked) => ok(verb === 'select' ? server.rows[table] : [{ id: 'touched' }])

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
        return (row: unknown) => {
          if (name === 'delete' || name === 'update' || name === 'upsert') Object.assign(asked, { verb: name, row })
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
  rpc: () => server.claim(),
  functions: {
    invoke: (name: string, { body }: { body?: { action: string } }) => {
      if (name === 'quote') server.askedQuote += 1
      else if (body) server.askedGoogle.push(body)
      const data = body ? server.google(body.action) : server.quote()
      return Promise.resolve(data === null ? { data, error: { message: 'failed' } } : { data, error: null })
    },
  },
  auth: {
    onAuthStateChange: (listener: (event: string, session: Session) => void) => {
      server.session = (session) => listener('SIGNED_IN', session)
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
