import { admin, call, client, REDIRECT, setting, sha256 } from '../_shared/database.ts'
import { tokenFromCode } from '../_shared/google.ts'

/**
 * Where Google sends someone back after they agree. Google can't sign in to the hub, so what proves the
 * request is the one-time code word a household member was given when they started. It works once, for 10 minutes.
 */
/** Where the app is hosted. Set once with `npx supabase secrets set APP_URL=https://<address>`. */
const APP = setting('APP_URL')
const goTo = (page: string) => new Response(null, { status: 302, headers: { Location: `${APP}/${page}` } })
const FAILED = 'google-not-connected'

Deno.serve(async (request) => {
  const query = new URL(request.url).searchParams
  const state = query.get('state')
  const code = query.get('code')
  if (!state || !code) return goTo(FAILED)
  try {
    const { data } = await admin
      .from('google_connection')
      .update({ state_hash: null, state_expires: null })
      .eq('state_hash', await sha256(state))
      .gt('state_expires', new Date().toISOString())
      .select('id')
    if (!data?.length) return goTo(FAILED)

    const token = await tokenFromCode(client(), code, REDIRECT)
    if (!token) return goTo(FAILED)
    await call('google_set_token', { token })
    const { error } = await admin.from('google_status').update({ connected: true, problem: null }).eq('id', true)
    return goTo(error ? FAILED : 'google-connected')
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unknown problem')
    return goTo(FAILED)
  }
})
