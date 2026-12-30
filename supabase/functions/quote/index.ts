import { admin, setting } from '../_shared/database.ts'
import {
  londonDate,
  quoteFor,
  QuoteError,
  quoteUrl,
  type Category,
  type Quote,
  type QuoteStore,
} from '../_shared/quote.ts'

/**
 * The quote of the day, for the wall.
 *
 * Published without Supabase's own sign-in check, like the Google functions, so every request is checked here:
 * anyone with a role in the household, the wall included. Test accounts are let in too, because a quote gives
 * nothing away, and that lets the lock tests prove the wall is answered.
 */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
}
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS })
const ROLES = ['meldee', 'jaye', 'wall']
const WAIT_MS = 8000

async function isMember(request: Request): Promise<boolean> {
  const token = request.headers.get('authorization')?.replace(/^Bearer /i, '')
  if (!token) return false
  const { data } = await admin.auth.getUser(token)
  if (!data.user) return false
  const member = await admin.from('members').select('role').eq('user_id', data.user.id).in('role', ROLES).maybeSingle()
  return !!member.data
}

const store: QuoteStore = {
  saved: async (date) => {
    const { data, error } = await admin.from('daily_quote').select('quote, author').eq('day', date).maybeSingle()
    if (error) throw new Error(`Database refused: ${error.code}`)
    return data as Quote | null
  },
  /* The day is the key, and a day that already has a quote keeps it. */
  keep: async (date, quote) => {
    const { error } = await admin
      .from('daily_quote')
      .upsert({ day: date, ...quote }, { onConflict: 'day', ignoreDuplicates: true })
    if (error) throw new Error(`Database refused: ${error.code}`)
  },
}

/** Only the status is ever reported: never the key, and never what they sent back. */
async function ask(category: Category): Promise<unknown> {
  const response = await fetch(quoteUrl(category), {
    headers: { 'X-Api-Key': setting('API_NINJAS_KEY') },
    signal: AbortSignal.timeout(WAIT_MS),
  }).catch(() => {
    throw new QuoteError('API Ninjas could not be reached')
  })
  if (!response.ok) throw new QuoteError(`API Ninjas answered ${response.status}`)
  return response.json().catch(() => null)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (request.method !== 'POST') return answer({ error: 'method' }, 405)
  try {
    if (!(await isMember(request))) return answer({ error: 'not allowed' }, 403)
    const quote = await quoteFor(londonDate(Date.now()), store, ask)
    return quote ? answer(quote) : answer({ error: 'too long' }, 502)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unknown problem')
    return error instanceof QuoteError ? answer({ error: 'unavailable' }, 502) : answer({ error: 'failed' }, 500)
  }
})
