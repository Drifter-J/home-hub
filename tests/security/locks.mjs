// Proves the database locks hold, against the real hosted project.
// Plays a stranger, an account with no role, a person and the wall, using throwaway accounts
// that are removed at the end. Run with: npm run test:locks
//
// The secret key is fetched through your Supabase sign-in each run and kept in memory only.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(
  readFileSync(new URL('../../.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.includes('=') && !line.startsWith('#'))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
)
const url = env.VITE_SUPABASE_URL
const publicKey = env.VITE_SUPABASE_KEY
const ref = new URL(url).host.split('.')[0]

const keys = execFileSync('npx', ['supabase', 'projects', 'api-keys', '--project-ref', ref, '--reveal', '-o', 'json'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'ignore'],
})
const secretKey = JSON.parse(keys.slice(keys.indexOf('['))).find((k) => k.type === 'secret').api_key

const options = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, secretKey, options)
const id = () => randomBytes(12).toString('hex')
const today = new Date().toISOString().slice(0, 10)
// Every row this run adds carries this label, so tidying up can never touch a real row.
const LABEL = `Locks test ${id().slice(0, 8)}`

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : detail)
}
/** Refused means an error, or no rows touched. A lock can show either way. */
const refused = ({ data, error }) => !!error || data === null || data.length === 0
const allowed = ({ data, error }) => !error && Array.isArray(data) && data.length > 0

const made = []
/** `role` makes it a member straight away; `allowed` only lets it claim that role itself. */
async function account(role, allowed = null) {
  const email = `locks-test-${id()}@example.com`
  const password = randomBytes(24).toString('base64url')
  const app_metadata = allowed ? { home_role: allowed } : {}
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata })
  if (error) throw error
  made.push(data.user.id)
  if (role) {
    // Marked as a test account, so it can play a role the real household already holds.
    const added = await admin.from('members').insert({ user_id: data.user.id, role, test: true })
    if (added.error) throw added.error
  }
  const client = createClient(url, publicKey, options)
  const signedIn = await client.auth.signInWithPassword({ email, password })
  if (signedIn.error) throw signedIn.error
  return client
}

const todo = () => ({ id: id(), list: 'shopping', title: LABEL })
const expense = () => ({
  id: id(),
  kind: 'expense',
  date: today,
  pence: 101,
  title: LABEL,
  paid_by: 'jaye',
  share_meldee: 50,
  share_jaye: 51,
})
const trip = () => ({ id: id(), name: LABEL, currency: 'JPY' })
const TABLES = ['todos', 'plans', 'groups', 'money', 'settings', 'members']

try {
  // A row for others to try to read or change.
  const seedTodo = todo()
  const seedMoney = expense()
  await admin.from('todos').insert(seedTodo).throwOnError()
  await admin.from('money').insert(seedMoney).throwOnError()
  const seedTrip = trip()
  await admin.from('groups').insert(seedTrip).throwOnError()

  // 1. A stranger with only the public key
  const stranger = createClient(url, publicKey, options)
  for (const table of TABLES) check(`stranger can't read ${table}`, refused(await stranger.from(table).select('*')))
  check("stranger can't add a to-do", refused(await stranger.from('todos').insert(todo()).select()))
  check("stranger can't add money", refused(await stranger.from('money').insert(expense()).select()))
  check("stranger can't add a group", refused(await stranger.from('groups').insert(trip()).select()))
  check(
    "stranger can't change a to-do",
    refused(await stranger.from('todos').update({ title: 'hacked' }).eq('id', seedTodo.id).select()),
  )
  check("stranger can't delete a to-do", refused(await stranger.from('todos').delete().eq('id', seedTodo.id).select()))
  check("stranger can't claim a role", !!(await stranger.rpc('claim_role', { wanted: 'jaye' })).error)
  const signUp = await stranger.auth.signUp({
    email: `locks-test-${id()}@example.com`,
    password: randomBytes(24).toString('base64url'),
  })
  check("stranger can't create an account", !!signUp.error && !signUp.data.user, signUp.error?.message)
  if (signUp.data.user) made.push(signUp.data.user.id)

  // 2. A real account that has no role
  const nobody = await account(null)
  for (const table of ['todos', 'plans', 'groups', 'money', 'settings'])
    check(`account with no role can't read ${table}`, refused(await nobody.from(table).select('*')))
  check("account with no role can't add a to-do", refused(await nobody.from('todos').insert(todo()).select()))
  check(
    "account with no role can't give itself one directly",
    refused(
      await nobody
        .from('members')
        .insert({ user_id: made.at(-1), role: 'jaye' })
        .select(),
    ),
  )
  check('claiming an unknown role is refused', !!(await nobody.rpc('claim_role', { wanted: 'admin' })).error)
  const notAllowed = (result) => result.error?.code === '42501'
  check(
    "account with no role allowed can't claim one",
    notAllowed(await nobody.rpc('claim_role', { wanted: 'jaye' })),
    JSON.stringify((await nobody.rpc('claim_role', { wanted: 'jaye' })).error),
  )
  await nobody.auth.updateUser({ data: { home_role: 'jaye' } })
  check(
    "account can't allow itself a role through its own details",
    notAllowed(await nobody.rpc('claim_role', { wanted: 'jaye' })),
  )

  // 2b. An account allowed one role, but no member yet
  const allowedMel = await account(null, 'meldee')
  check(
    "account allowed one role can't claim another",
    notAllowed(await allowedMel.rpc('claim_role', { wanted: 'jaye' })),
  )
  check(
    "account allowed the wall can't claim a person",
    notAllowed(await (await account(null, 'wall')).rpc('claim_role', { wanted: 'meldee' })),
  )
  const allowedJay = await account(null, 'jaye')
  const second = await allowedJay.rpc('claim_role', { wanted: 'jaye' })
  check(
    "an allowed role someone already holds can't be claimed",
    second.error?.code === '23505',
    JSON.stringify(second.error ?? second.data),
  )
  const realJay = await admin.from('members').select('user_id').eq('role', 'jaye').eq('test', false).maybeSingle()
  if (realJay.data) {
    const extra = await admin.auth.admin.createUser({ email: `locks-test-${id()}@example.com`, email_confirm: true })
    if (extra.error) throw extra.error
    made.push(extra.data.user.id)
    const duplicate = await admin.from('members').insert({ user_id: extra.data.user.id, role: 'jaye' }).select()
    check('even the admin key cannot give a second real account the same role', refused(duplicate))
  }

  // 3. A person
  const person = await account('jaye')
  const mine = todo()
  check('person can add a to-do', allowed(await person.from('todos').insert(mine).select()))
  check('person can read to-dos', allowed(await person.from('todos').select('*')))
  check(
    'person can change a to-do',
    allowed(
      await person
        .from('todos')
        .update({ title: `${LABEL} changed` })
        .eq('id', mine.id)
        .select(),
    ),
  )
  check('person can delete a to-do', allowed(await person.from('todos').delete().eq('id', mine.id).select()))
  const plan = { id: id(), owner: 'both', title: LABEL, date: today, start_min: 600, end_min: 660 }
  check('person can add a plan', allowed(await person.from('plans').insert(plan).select()))
  const spent = expense()
  check('person can add money', allowed(await person.from('money').insert(spent).select()))
  check('person can read money', allowed(await person.from('money').select('*')))
  check(
    'an expense can have a category',
    allowed(
      await person
        .from('money')
        .insert({ ...expense(), category: 'Bills' })
        .select(),
    ),
  )
  check(
    'a category we don’t have is refused',
    refused(
      await person
        .from('money')
        .insert({ ...expense(), category: 'Travel' })
        .select(),
    ),
  )
  const mineToo = trip()
  check('person can add a group', allowed(await person.from('groups').insert(mineToo).select()))
  const abroad = { ...expense(), group_id: mineToo.id, currency: 'JPY' }
  check('person can add money to a group', allowed(await person.from('money').insert(abroad).select()))
  check(
    'a currency we don’t have is refused',
    refused(
      await person
        .from('money')
        .insert({ ...expense(), currency: 'XYZ' })
        .select(),
    ),
  )
  check(
    'money in a group that doesn’t exist is refused',
    refused(
      await person
        .from('money')
        .insert({ ...expense(), group_id: id() })
        .select(),
    ),
  )
  check(
    'a group with something in it can’t be deleted',
    refused(await person.from('groups').delete().eq('id', mineToo.id).select()),
  )
  await person.from('money').delete().eq('id', abroad.id).throwOnError()
  check('an empty group can be deleted', allowed(await person.from('groups').delete().eq('id', mineToo.id).select()))
  check('person can read settings', allowed(await person.from('settings').select('*')))
  check(
    'shares that do not add up are refused',
    refused(
      await person
        .from('money')
        .insert({ ...expense(), share_jaye: 40 })
        .select(),
    ),
  )
  check(
    'a plan that ends before it starts is refused',
    refused(
      await person
        .from('plans')
        .insert({ ...plan, id: id(), start_min: 700, end_min: 600 })
        .select(),
    ),
  )
  check(
    'a plan with a start but no end is refused',
    refused(
      await person
        .from('plans')
        .insert({ ...plan, id: id(), end_min: null })
        .select(),
    ),
  )
  check(
    'a plan with an end but no start is refused',
    refused(
      await person
        .from('plans')
        .insert({ ...plan, id: id(), start_min: null })
        .select(),
    ),
  )
  check(
    'an all-day plan is allowed',
    allowed(
      await person
        .from('plans')
        .insert({ ...plan, id: id(), start_min: null, end_min: null })
        .select(),
    ),
  )
  check(
    'a made-up list is refused',
    refused(
      await person
        .from('todos')
        .insert({ ...todo(), list: 'everyone' })
        .select(),
    ),
  )
  check(
    'the old Both list is refused',
    refused(
      await person
        .from('todos')
        .insert({ ...todo(), list: 'both' })
        .select(),
    ),
  )
  check(
    "person can't change who is who",
    refused(await person.from('members').update({ role: 'wall' }).neq('role', 'none').select()),
  )
  check("person can't remove a member", refused(await person.from('members').delete().neq('role', 'none').select()))
  check("person can't claim a second role", !!(await person.rpc('claim_role', { wanted: 'meldee' })).error)

  // 4. The wall
  const wall = await account('wall')
  check('wall can read to-dos', allowed(await wall.from('todos').select('*')))
  check('wall can read plans', allowed(await wall.from('plans').select('*')))
  check('wall can read settings', allowed(await wall.from('settings').select('*')))
  check("wall can't read money", refused(await wall.from('money').select('*')))
  check("wall can't add money", refused(await wall.from('money').insert(expense()).select()))
  check("wall can't read groups", refused(await wall.from('groups').select('*')))
  check("wall can't add a group", refused(await wall.from('groups').insert(trip()).select()))
  check(
    "wall can't change a group",
    refused(await wall.from('groups').update({ name: 'hacked' }).eq('id', seedTrip.id).select()),
  )
  check("wall can't delete a group", refused(await wall.from('groups').delete().eq('id', seedTrip.id).select()))
  check("wall can't add a to-do", refused(await wall.from('todos').insert(todo()).select()))
  check(
    "wall can't change a to-do",
    refused(await wall.from('todos').update({ title: 'hacked' }).eq('id', seedTodo.id).select()),
  )
  check("wall can't delete a to-do", refused(await wall.from('todos').delete().eq('id', seedTodo.id).select()))
  check("wall can't delete a plan", refused(await wall.from('plans').delete().eq('id', plan.id).select()))
  check(
    "wall can't change settings",
    refused(await wall.from('settings').update({ wake_minutes: 99 }).eq('id', true).select()),
  )

  // 4b. Google Calendar: the sign-in and addresses are for the server only
  const SERVER_ONLY = ['google_connection', 'google_calendars', 'google_links', 'google_outbox']
  for (const [name, who] of Object.entries({ stranger, nobody, person, wall })) {
    for (const table of SERVER_ONLY) check(`${name} can't read ${table}`, refused(await who.from(table).select('*')))
    for (const [fn, values] of Object.entries({
      google_get_token: {},
      google_set_token: { token: 'x' },
      google_is_timer: { given: 'x' },
      google_take_turn: {},
      google_queue_existing: {},
      google_apply: { plans: [], links: [], gone: [] },
      google_forget: { keep_before: '2999-01-01' },
    }))
      check(`${name} can't run ${fn}`, !!(await who.rpc(fn, values)).error)
    // Test accounts are refused too, so no test can ever touch the real calendars.
    for (const action of ['connect', 'calendars', 'choose', 'sync', 'disconnect']) {
      const asked = await who.functions.invoke('google', { body: { action } })
      check(`${name} can't ask Google to ${action}`, asked.error?.context?.status === 403, String(asked.error))
    }
  }
  check('person can see whether Google works', allowed(await person.from('google_status').select('*')))
  check(
    "person can't change whether Google works",
    refused(await person.from('google_status').update({ connected: true }).eq('id', true).select()),
  )
  check("wall can't see whether Google works", refused(await wall.from('google_status').select('*')))
  const forged = await person
    .from('plans')
    .insert({ ...plan, id: id(), tentative: true, google: 'locked' })
    .select()
  check("person can't mark a plan as from Google", forged.data?.[0]?.google === null, JSON.stringify(forged.error))
  const noted = await admin.from('google_outbox').select('plan_id').eq('plan_id', plan.id)
  check('a test plan is never queued for Google', !noted.error && noted.data.length === 0)

  // 4c. The quote of the day: only the server keeps it, and only the household is given it
  const quote = { day: '1999-01-01', quote: LABEL, author: LABEL }
  for (const [name, who] of Object.entries({ stranger, nobody, person, wall })) {
    check(`${name} can't read daily_quote`, refused(await who.from('daily_quote').select('*')))
    check(`${name} can't add a quote`, refused(await who.from('daily_quote').insert(quote).select()))
    check(
      `${name} can't change a quote`,
      refused(await who.from('daily_quote').update({ quote: 'hacked' }).gte('day', '1999-01-01').select()),
    )
    check(
      `${name} can't delete a quote`,
      refused(await who.from('daily_quote').delete().gte('day', '1999-01-01').select()),
    )
  }
  for (const [name, who] of Object.entries({ stranger, nobody })) {
    const asked = await who.functions.invoke('quote')
    check(`${name} can't ask for the quote`, asked.error?.context?.status === 403, String(asked.error))
  }
  // Let in means an answer, or 502 when API Ninjas had nothing short enough or could not be reached.
  // The first request of a day asks them up to 5 times; after that the saved quote is given.
  for (const [name, who] of Object.entries({ person, wall })) {
    const asked = await who.functions.invoke('quote')
    const given = typeof asked.data?.quote === 'string' && typeof asked.data?.author === 'string'
    check(`${name} is given the quote`, given || asked.error?.context?.status === 502, String(asked.error))
  }

  // 4d. Deleting an account: nobody but the server runs it, and a test account takes nothing of the household's
  const whoever = made[0]
  for (const [name, who] of Object.entries({ stranger, nobody, person, wall }))
    check(
      `${name} can't run delete_account`,
      (await who.rpc('delete_account', { who: whoever, everything: true })).error?.code === '42501',
    )
  for (const [name, who] of Object.entries({ stranger, nobody, wall })) {
    const asked = await who.functions.invoke('account', { body: { action: 'delete', everything: true } })
    check(`${name} can't ask to delete an account`, asked.error?.context?.status === 403, String(asked.error))
  }
  const leaver = await account('jaye')
  const leaverId = made.at(-1)
  const theirs = { ...todo(), list: 'jaye' }
  await admin.from('todos').insert(theirs).throwOnError()
  const count = async (table) =>
    (await admin.from(table).select('*', { count: 'exact', head: true }).throwOnError()).count
  const members = async () =>
    (await admin.from('members').select('user_id').eq('test', false).throwOnError()).data.length
  const [moneyBefore, realBefore] = [await count('money'), await members()]
  const left4d = await leaver.functions.invoke('account', { body: { action: 'delete', everything: true } })
  check('a person can delete their own account', left4d.data?.done === true, String(left4d.error))
  const found = await admin.auth.admin.getUserById(leaverId)
  check('the deleted account is gone', !found.data?.user)
  check('a deleted account can read nothing', refused(await leaver.from('todos').select('*')))
  const kept = await admin.from('todos').select('id').eq('id', theirs.id)
  check("a test account leaving keeps the household's to-dos", kept.data?.length === 1)
  check("a test account leaving keeps the household's money", (await count('money')) === moneyBefore)
  check('a test account leaving keeps the real accounts', (await members()) === realBefore)

  // 5. Live updates: the wall hears about to-dos, but nothing at all about money, not even deletes.
  // Two channels: once money is out of live updates, a channel that also asks for money hears nothing.
  const heard = []
  const join = (table) =>
    new Promise((resolve) => {
      const channel = wall
        .channel(`locks-${table}-${id()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table }, (p) => heard.push(`${table} ${p.eventType}`))
      channel.subscribe((status) => status !== 'SUBSCRIBED' || resolve(channel))
      setTimeout(() => resolve(channel), 15_000)
    })
  const channels = [await join('todos'), await join('money'), await join('groups')]
  // Listening starts a moment after joining, so add to-dos until one is heard. Only then is a
  // silence about money worth anything.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  for (let i = 0; i < 10 && !heard.includes('todos INSERT'); i++) {
    await admin.from('todos').insert(todo()).throwOnError()
    for (let j = 0; j < 4 && !heard.includes('todos INSERT'); j++) await sleep(500)
  }
  check('wall hears a new to-do live', heard.includes('todos INSERT'), JSON.stringify(heard))
  const gone = expense()
  await admin.from('money').insert(gone).throwOnError()
  await admin.from('money').update({ pence: 102, share_jaye: 52 }).eq('id', gone.id).throwOnError()
  await admin.from('money').delete().eq('id', gone.id).throwOnError()
  const left = trip()
  await admin.from('groups').insert(left).throwOnError()
  await admin.from('groups').delete().eq('id', left.id).throwOnError()
  await sleep(5000)
  check(
    'wall hears nothing about money or its groups, not even a delete',
    !heard.some((h) => h.startsWith('money') || h.startsWith('groups')),
    JSON.stringify(heard),
  )
  for (const channel of channels) await wall.removeChannel(channel)

  // Nothing above got through
  const after = await admin.from('todos').select('title').eq('id', seedTodo.id).single()
  check('the to-do is untouched', after.data?.title === LABEL, JSON.stringify(after.data))
  const wake = await admin.from('settings').select('wake_minutes').single()
  check('settings are untouched', wake.data?.wake_minutes !== 99)
} catch (error) {
  failed += 1
  console.log('STOPPED:', error.message)
} finally {
  for (const table of ['todos', 'plans', 'money']) await admin.from(table).delete().like('title', `${LABEL}%`)
  await admin.from('groups').delete().like('name', `${LABEL}%`)
  await admin.from('daily_quote').delete().eq('quote', LABEL)
  for (const userId of made) await admin.auth.admin.deleteUser(userId)
  const left = await admin.from('members').select('user_id').in('user_id', made)
  check('test accounts removed', (left.data ?? []).length === 0)
}
console.log(failed ? `${failed} failed` : 'All locks hold')
process.exit(failed ? 1 : 0)
