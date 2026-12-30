// Proves syncing: a phone and a wall in two separate browsers, signed in to the real database
// with throwaway accounts. A change on the phone must reach the wall, Money must not, and
// changes made offline must arrive once the connection returns. Everything it adds is removed.
// Run with: npm run test:sync
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const PORT = process.env.PORT || 4183
// Set BASE to test the hosted app, for example BASE=https://example.workers.dev
const BASE = process.env.BASE || `http://127.0.0.1:${PORT}`
const dir = mkdtempSync(join(tmpdir(), 'hub-sync-'))
const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const ref = new URL(env.VITE_SUPABASE_URL).host.split('.')[0]
const keys = execFileSync('npx', ['supabase', 'projects', 'api-keys', '--project-ref', ref, '--reveal', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
const admin = createClient(env.VITE_SUPABASE_URL, JSON.parse(keys.slice(keys.indexOf('['))).find((k) => k.type === 'secret').api_key, { auth: { persistSession: false } })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const tag = randomBytes(3).toString('hex')
let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : detail)
}

const made = []
async function account(role) {
  const email = `sync-test-${randomBytes(6).toString('hex')}@example.com`
  const password = randomBytes(24).toString('base64url')
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  made.push(data.user.id)
  // Marked as a test account, so it can play a role the real household already holds.
  await admin.from('members').insert({ user_id: data.user.id, role, test: true }).throwOnError()
  return { email, password }
}

const chromes = []
async function browser(debugPort, width, height) {
  const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${join(dir, String(debugPort))}`, 'about:blank'], { stdio: 'ignore' })
  chromes.push(chrome)
  let pages
  for (let i = 0; i < 60 && !pages; i++) {
    await sleep(150)
    pages = await fetch(`http://127.0.0.1:${debugPort}/json`).then((r) => r.json(), () => undefined)
  }
  const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const waiting = {}
  const errors = []
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
    waiting[m.id]?.(m.result)
  }
  const send = (method, params = {}) => new Promise((r) => { waiting[++id] = r; ws.send(JSON.stringify({ id, method, params })) })
  const js = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Network.enable')
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
  const find = `(t)=>[...document.querySelectorAll('button,a')].filter(e=>e.getClientRects().length).find(e=>e.textContent.trim()===t||e.getAttribute('aria-label')===t)`
  const page = {
    errors,
    js,
    go: async (path) => {
      await send('Page.navigate', { url: `${BASE}${path}` })
      await sleep(400)
      /* A hosted page takes longer than a local one, so wait until something is on screen. */
      for (let i = 0; i < 100 && !((await js('document.body?.innerText')) ?? '').trim(); i++) await sleep(150)
      await sleep(400)
    },
    text: () => js('document.body.innerText'),
    has: async (t) => ((await js('document.body.innerText')) ?? '').includes(t),
    until: async (f, ms = 15000) => { const start = Date.now(); while (Date.now() - start < ms) { if (await f()) return Date.now() - start; await sleep(150) } return -1 },
    click: async (t) => { if (!(await js(`(()=>{const e=(${find})(${JSON.stringify(t)});if(!e)return false;e.click();return true})()`))) throw new Error(`no control: ${t}`); await sleep(250) },
    type: async (label, value) => {
      const ok = await js(`(()=>{const e=[...document.querySelectorAll('input')].find(i=>i.getAttribute('aria-label')===${JSON.stringify(label)}||i.placeholder===${JSON.stringify(label)}||i.closest('label')?.firstChild?.textContent.trim()===${JSON.stringify(label)});if(!e)return false;e.focus();e.select();return true})()`)
      if (!ok) throw new Error(`no field: ${label}`)
      await send('Input.insertText', { text: value })
      await sleep(100)
    },
    enter: async () => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined }); await sleep(250) },
    offline: (off) => send('Network.emulateNetworkConditions', { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
    shot: async (name) => writeFileSync(join(dir, name), Buffer.from((await send('Page.captureScreenshot')).data, 'base64')),
    signIn: async ({ email, password }) => { await page.type('Email', email); await page.type('Password', password); await page.click('Sign in') },
  }
  return page
}

const title = (what) => `Sync test ${tag} ${what}`
try {
  const [personLogin, wallLogin] = await Promise.all([account('jaye'), account('wall')])
  const [phone, wall] = await Promise.all([browser(9401, 390, 844), browser(9402, 1080, 1920)])

  await phone.go('/')
  check('phone asks you to sign in', await phone.has('Sign in'))
  await phone.signIn({ email: personLogin.email, password: 'wrong-password-123' })
  check('wrong password is refused politely', (await phone.until(() => phone.has('That email or password isn’t right.'))) >= 0)
  await phone.signIn(personLogin)
  check('phone opens after signing in', (await phone.until(() => phone.has('Due today'))) >= 0, await phone.text())

  await wall.go('/wall?on=always&rotate=0')
  check('wall asks you to sign in', await wall.has('Sign in'))
  await wall.signIn(wallLogin)
  check('wall opens after signing in', (await wall.until(() => wall.has('East Acton'), 30000)) >= 0)

  // A to-do added on the phone reaches the wall
  await phone.go('/#/todos')
  await phone.click('Add to a list')
  await phone.type('To-do', title('one'))
  await phone.enter()
  const took = await wall.until(() => wall.has(title('one')))
  check('to-do reaches the wall', took >= 0)
  if (took >= 0) console.log(`     it took ${(took / 1000).toFixed(1)} s`)
  check('and is in the database', ((await admin.from('todos').select('id').eq('title', title('one'))).data ?? []).length === 1)

  // Ticking it off crosses it out on the wall
  await phone.click(`Tick off ${title('one')}`)
  check('ticking it off reaches the wall', (await wall.until(() => wall.js(`[...document.querySelectorAll('.todos li.done')].some(l=>l.textContent.includes(${JSON.stringify(title('one'))}))`))) >= 0)

  // A plan
  await phone.go('/#/calendar')
  await phone.click('Add a plan')
  await phone.type('Plan', title('plan'))
  await phone.click('Save plan')
  check('plan reaches the wall', (await wall.until(() => wall.has(title('plan')))) >= 0)

  // Money is saved but never reaches the wall
  await phone.go('/#/money')
  await phone.click('Add expense')
  await phone.type('What for', title('money'))
  await phone.type('Cost in pounds', '38.40')
  await phone.click('Save')
  check('expense is in the database', (await phone.until(async () => ((await admin.from('money').select('id').eq('title', title('money'))).data ?? []).length === 1)) >= 0)
  await sleep(1500)
  // The household's own plans are on the wall too, and one may have a pound sign in its name. So this looks for
  // the test's own expense and its amounts.
  const shown = await wall.text()
  const money = [title('money'), '38.40', '£19.20'].filter((words) => shown.includes(words))
  check('wall never shows money', money.length === 0, money.join(', '))
  check('wall holds no money in its saved copy', await wall.js(`JSON.parse(localStorage['hub-data-v1']).money.length===0`))

  // Signing in on a second device shows what is already there
  await phone.go('/#/money')
  check('phone still shows the balance after a reload', (await phone.until(() => phone.has('£19.20'))) >= 0)

  // Offline: the change waits, then arrives
  await phone.go('/#/todos')
  await phone.offline(true)
  await phone.click('Add to a list')
  await phone.type('To-do', title('offline'))
  await phone.enter()
  check('offline to-do shows on the phone at once', await phone.has(title('offline')))
  await phone.go('/#/more')
  check('phone says a change is waiting', (await phone.until(() => phone.has('waiting to send'), 5000)) >= 0, await phone.text())
  await sleep(1000)
  check('wall does not have it yet', !(await wall.has(title('offline'))))
  await phone.offline(false)
  await phone.js(`dispatchEvent(new Event('online'))`)
  check('it reaches the wall once back online', (await wall.until(() => wall.has(title('offline')), 30000)) >= 0)
  check('phone says everything is saved', (await phone.until(() => phone.has('Everything is saved'), 10000)) >= 0)

  // Deleting
  await phone.go('/#/todos')
  await phone.click(title('offline'))
  await phone.click('Delete')
  check('deleting reaches the wall', (await wall.until(async () => !(await wall.has(title('offline'))))) >= 0)

  // Signing out clears the device
  await phone.go('/#/more')
  await phone.click('Sign out')
  check('signing out returns to sign-in', (await phone.until(() => phone.has('Password'))) >= 0)
  check('and leaves no household data on the phone', await phone.js(`(()=>{const d=JSON.parse(localStorage['hub-data-v1']);return d.todos.length+d.money.length+d.plans.length===0})()`))

  await wall.shot('wall.png')
  check('no errors in either browser', phone.errors.length + wall.errors.length === 0, JSON.stringify([...phone.errors, ...wall.errors]).slice(0, 400))
} catch (error) {
  failed += 1
  console.log('STOPPED:', error.message)
} finally {
  for (const table of ['todos', 'plans', 'money']) await admin.from(table).delete().like('title', `Sync test ${tag}%`)
  for (const userId of made) await admin.auth.admin.deleteUser(userId)
  const left = await Promise.all(['todos', 'plans', 'money'].map((t) => admin.from(t).select('id').like('title', `Sync test ${tag}%`)))
  check('everything the test added is removed', left.every((r) => (r.data ?? []).length === 0))
  chromes.forEach((c) => c.kill())
}
console.log(failed ? `${failed} failed` : 'Syncing works', `(screenshots: ${dir})`)
process.exit(failed ? 1 : 0)
