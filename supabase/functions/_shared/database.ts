import { createClient } from 'npm:@supabase/supabase-js@2'
import type { Calendars, LinkRow, Person, PlanRow } from './events.ts'
import { connectTo, type Client } from './google.ts'
import type { Problem, Store, Waiting } from './sync.ts'

/** The server's own access to the database. The keys come from Supabase and never leave the server. */
export function setting(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}

function secretKey(): string {
  const keys: unknown = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  const first: unknown = typeof keys === 'object' && keys ? Object.values(keys)[0] : undefined
  return typeof first === 'string' ? first : setting('SUPABASE_SERVICE_ROLE_KEY')
}

export const admin = createClient(setting('SUPABASE_URL'), secretKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
})
export const REDIRECT = `${setting('SUPABASE_URL')}/functions/v1/google-callback`
export const client = (): Client => ({ id: setting('GOOGLE_CLIENT_ID'), secret: setting('GOOGLE_CLIENT_SECRET') })

/** Stops with the database's own code, never the row, which could hold a plan's name. */
function check(error: { code: string } | null) {
  if (error) throw new Error(`Database refused: ${error.code}`)
}

export async function call<T>(name: string, values: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await admin.rpc(name, values)
  check(error)
  return data as T
}

const PAGE = 1000
/** The database hands over at most 1000 rows at a time. */
async function every<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { code: string } | null }>,
) {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    check(error)
    const next = (data ?? []) as T[]
    rows.push(...next)
    if (next.length < PAGE) return rows
  }
}

export async function chosenCalendars(): Promise<Partial<Calendars>> {
  const { data, error } = await admin.from('google_calendars').select('person, calendar_id')
  check(error)
  return Object.fromEntries(
    ((data ?? []) as { person: Person; calendar_id: string }[]).map((row) => [row.person, row.calendar_id]),
  )
}

export async function connect() {
  const token = await call<string | null>('google_get_token')
  if (!token) throw new Error('Google is not connected')
  return connectTo(client(), token)
}

export const linkedIds = async () =>
  (
    await every<{ plan_id: string }>((from, to) =>
      admin.from('google_links').select('plan_id').order('plan_id').range(from, to),
    )
  ).map((row) => row.plan_id)

export const store: Store = {
  takeTurn: () => call<boolean>('google_take_turn'),
  endTurn: async () => check((await admin.from('google_connection').update({ busy_until: null }).eq('id', true)).error),
  calendars: async () => {
    const { meldee, jaye } = await chosenCalendars()
    return meldee && jaye ? { meldee, jaye } : null
  },
  waiting: () => every<Waiting>((from, to) => admin.from('google_outbox').select('*').order('version').range(from, to)),
  plan: async (id) => {
    const { data, error } = await admin.from('plans').select('*').eq('id', id).maybeSingle()
    check(error)
    return data as PlanRow | null
  },
  link: async (id) => {
    const { data, error } = await admin.from('google_links').select('*').eq('plan_id', id).maybeSingle()
    check(error)
    return data as LinkRow | null
  },
  saveLink: async (link) => check((await admin.from('google_links').upsert(link)).error),
  dropLink: async (id) => check((await admin.from('google_links').delete().eq('plan_id', id)).error),
  sent: async (item) =>
    check((await admin.from('google_outbox').delete().eq('plan_id', item.plan_id).eq('version', item.version)).error),
  tryAgain: async (item) =>
    check(
      (
        await admin
          .from('google_outbox')
          .update({ tries: item.tries + 1 })
          .eq('plan_id', item.plan_id)
          .eq('version', item.version)
      ).error,
    ),
  linkedPlans: async (from, to) => {
    const linked = new Set(await linkedIds())
    const dated = await every<{ id: string }>((first, last) =>
      admin.from('plans').select('id').gte('date', from).lt('date', to).order('id').range(first, last),
    )
    return dated.map((row) => row.id).filter((id) => linked.has(id))
  },
  apply: async (plans, links, gone) => void (await call('google_apply', { plans, links, gone })),
  finished: async (problem: Problem | null) =>
    check(
      (
        await admin
          .from('google_status')
          .update({ problem, ...(problem === null && { synced_at: new Date().toISOString() }) })
          .eq('id', true)
      ).error,
    ),
}

export async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}
