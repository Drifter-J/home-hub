import { admin, call, store } from '../_shared/database.ts'
import { PEOPLE } from '../_shared/events.ts'
import { revoke } from '../_shared/google.ts'

/**
 * Deletes the account that asks. What goes and what stays is decided by `delete_account` in the database.
 *
 * Published without Supabase's own sign-in check, like the other functions, so every request is checked here. It
 * only ever deletes the account whose sign-in came with the request: there is no way to name another. Test accounts
 * are let in, because the database deletes nothing of the household's for one, and the lock tests prove it.
 */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
}
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS })
/** The database's code for a household that isn't what the person was told. */
const CHANGED = '55000'

async function askedBy(request: Request): Promise<{ id: string; test: boolean } | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer /i, '')
  if (!token) return null
  const { data } = await admin.auth.getUser(token)
  if (!data.user) return null
  const member = await admin.from('members').select('test').eq('user_id', data.user.id).in('role', PEOPLE).maybeSingle()
  return member.data ? { id: data.user.id, test: member.data.test === true } : null
}

async function remove(who: string, everything: boolean) {
  const { error } = await admin.rpc('delete_account', { who, everything })
  if (error?.code === CHANGED) return answer({ done: false, reason: 'changed' })
  if (error) throw new Error(`Database refused: ${error.code}`)
  return answer({ done: true })
}

async function removePerson(who: string, everything: boolean) {
  /* A sync halfway through would put plans back. */
  if (!(await store.takeTurn())) return answer({ done: false, reason: 'busy' })
  try {
    /* Read first: the database forgets it with the account. */
    const token = await call<string | null>('google_get_token')
    const answered = await remove(who, everything)
    /* If Google can't be told, the sign-in is already forgotten here. */
    if (token && (await answered.clone().json()).done) await revoke(token).catch(() => {})
    return answered
  } finally {
    /* The account is gone by now, so a failure here must not say otherwise. The turn lapses by itself. */
    await store.endTurn().catch(() => {})
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (request.method !== 'POST') return answer({ error: 'method' }, 405)
  try {
    const person = await askedBy(request)
    if (!person) return answer({ error: 'not allowed' }, 403)
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    if (body.action !== 'delete' || typeof body.everything !== 'boolean')
      return answer({ error: 'unknown action' }, 400)
    return await (person.test ? remove(person.id, body.everything) : removePerson(person.id, body.everything))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unknown problem')
    return answer({ error: 'failed' }, 500)
  }
})
