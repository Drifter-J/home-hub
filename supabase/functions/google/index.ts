import { admin, call, chosenCalendars, client, connect, REDIRECT, sha256, store } from '../_shared/database.ts'
import { addDays, inLondon, PEOPLE, type Person } from '../_shared/events.ts'
import { consentUrl, GoogleError, revoke } from '../_shared/google.ts'
import { DAYS_BACK, sync } from '../_shared/sync.ts'

/**
 * Everything the phones ask about Google Calendar, and the timer's regular sync.
 *
 * It is published without Supabase's own sign-in check, because the timer has no account, so every request is
 * checked here: a real household member, or the timer's key. The timer may only sync.
 */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
}
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS })
const STATE_LASTS_MS = 10 * 60_000

/** Test accounts are turned away: they must never touch the household's real calendars. */
async function isPerson(request: Request): Promise<boolean> {
  const token = request.headers.get('authorization')?.replace(/^Bearer /i, '')
  if (!token) return false
  const { data } = await admin.auth.getUser(token)
  if (!data.user) return false
  const member = await admin
    .from('members')
    .select('role')
    .eq('user_id', data.user.id)
    .eq('test', false)
    .in('role', PEOPLE)
    .maybeSingle()
  return !!member.data
}

async function setStatus(values: Record<string, unknown>) {
  const { error } = await admin.from('google_status').update(values).eq('id', true)
  if (error) throw new Error(`Database refused: ${error.code}`)
}

async function start() {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
  const { error } = await admin
    .from('google_connection')
    .update({ state_hash: await sha256(state), state_expires: new Date(Date.now() + STATE_LASTS_MS).toISOString() })
    .eq('id', true)
  if (error) throw new Error(`Database refused: ${error.code}`)
  return answer({ url: consentUrl(client().id, REDIRECT, state) })
}

async function calendars() {
  const google = await connect()
  const [list, chosen] = await Promise.all([google.calendars(), chosenCalendars()])
  return answer({ calendars: list, chosen })
}

async function choose(wanted: Record<Person, unknown>) {
  const list = await (await connect()).calendars()
  const canUse = (id: unknown): id is string => list.some((c) => c.id === id && c.writable)
  const { meldee, jaye } = wanted
  if (!canUse(meldee) || !canUse(jaye) || meldee === jaye) return answer({ error: 'choice' }, 400)
  /* Take both out first, so swapping them over never has one calendar down for two people. */
  const cleared = await admin.from('google_calendars').delete().in('person', PEOPLE)
  const saved = await admin.from('google_calendars').insert([
    { person: 'meldee', calendar_id: meldee },
    { person: 'jaye', calendar_id: jaye },
  ])
  if (cleared.error || saved.error) throw new Error('Database refused the calendars')
  /* Ready first: from then on the database notes every change, so none falls between the two. */
  await setStatus({ ready: true, problem: null })
  await call('google_queue_existing')
  return answer(await sync(store, connect))
}

/**
 * Plans that are in Google leave the hub, so connecting again brings them back once, not twice. Ones older than
 * the sync reads back would never return, so those stay.
 */
async function disconnect() {
  /* A sync halfway through would put plans back. */
  if (!(await store.takeTurn())) return answer({ error: 'busy' }, 409)
  try {
    return await forgetGoogle()
  } finally {
    await store.endTurn()
  }
}

async function forgetGoogle() {
  const token = await call<string | null>('google_get_token')
  await setStatus({ connected: false, ready: false, problem: null, synced_at: null })
  await call('google_set_token', { token: null })
  for (const table of ['google_calendars', 'google_outbox'] as const) {
    const { error } = await admin
      .from(table)
      .delete()
      .not(table === 'google_outbox' ? 'plan_id' : 'person', 'is', null)
    if (error) throw new Error(`Database refused: ${error.code}`)
  }
  await call('google_forget', { keep_before: addDays(inLondon(Date.now()).date, -DAYS_BACK) })
  /* If Google can't be told, the sign-in is already forgotten here. */
  if (token) await revoke(token).catch(() => {})
  return answer({ ok: true })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (request.method !== 'POST') return answer({ error: 'method' }, 405)
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const timerKey = request.headers.get('x-timer-key')
    const isTimer = !!timerKey && (await call<boolean>('google_is_timer', { given: timerKey }))
    if (!isTimer && !(await isPerson(request))) return answer({ error: 'not allowed' }, 403)

    if (body.action === 'sync') return answer(await sync(store, connect))
    if (isTimer) return answer({ error: 'not allowed' }, 403)
    if (body.action === 'connect') return await start()
    if (body.action === 'calendars') return await calendars()
    if (body.action === 'choose') return await choose({ meldee: body.meldee, jaye: body.jaye })
    if (body.action === 'disconnect') return await disconnect()
    return answer({ error: 'unknown action' }, 400)
  } catch (error) {
    if (error instanceof GoogleError && error.signedOut) {
      await setStatus({ problem: 'signed_out' }).catch(() => {})
      return answer({ error: 'signed_out' }, 409)
    }
    console.error(error instanceof Error ? error.message : 'Unknown problem')
    return answer({ error: 'failed' }, 500)
  }
})
