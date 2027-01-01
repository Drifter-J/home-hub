/**
 * `npm run explore`: lets Bombadil wander the phone app for a while, pressing and typing whatever it finds,
 * and checks the rules in `spec.ts` after every step.
 *
 *   npm run explore                        ten minutes
 *   npm run explore -- 3                   three minutes (or EXPLORE_MINUTES=3)
 *   npm run explore -- --reproduce <file>  repeat the steps saved in a trace
 *
 * It builds the app so that data stays in the browser and weather and trains are answered by
 * `live-server.mjs`, and serves it on this computer only. It takes no address: the explorer presses
 * everything, Delete included, so it must never be pointed at the real app.
 *
 * Ends with Bombadil's own code: 0 when it finished, 2 when a rule was broken, 1 when the tool itself failed.
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { serveLive } from './live-server.mjs'

/* The exact version, fetched when it runs. Its 53 MB stay out of `package.json`. */
const BOMBADIL = '@antithesishq/bombadil@0.9.0'
/* Their own ports, so a run never meets the flows' servers or a dev server. */
const APP_PORT = 4185
const LIVE_PORT = 4186
const ORIGIN = `http://127.0.0.1:${APP_PORT}`
const LIVE = `http://127.0.0.1:${LIVE_PORT}`
const BUILT = 'dist-explore'
const RESULTS = 'explore-results'
const TRACE = join(RESULTS, 'trace')
/* An iPhone's screen, as in the flows. */
const SCREEN = ['--width', '390', '--height', '844']
/* Addresses a build for exploring must not hold: the real weather, trains and database. */
const OUTSIDE = ['api.open-meteo.com', 'api.tfl.gov.uk', '.supabase.co']

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
process.chdir(root)
const say = (text) => process.stderr.write(`${text}\n`)

/** What was asked for: a number of minutes, or a trace to repeat. */
function request() {
  const [first, second] = process.argv.slice(2)
  if (first === '--reproduce') {
    if (!second) throw new Error('Give the trace to repeat: npm run explore -- --reproduce explore-results/trace')
    return { reproduce: resolve(process.env.INIT_CWD ?? root, second) }
  }
  const minutes = Number(first ?? process.env.EXPLORE_MINUTES ?? 10)
  if (!(minutes > 0 && minutes <= 120)) throw new Error('The length is a number of minutes, up to 120')
  return { seconds: Math.round(minutes * 60) }
}

/** Builds the app that keeps everything in its browser and asks this computer for weather and trains. */
function build() {
  const env = {
    ...process.env,
    VITE_LOCAL_ONLY: '1',
    /* Set to nothing, so that the real database's address is left out even where the shell has it. */
    VITE_SUPABASE_URL: '',
    VITE_SUPABASE_KEY: '',
    VITE_WEATHER_API: LIVE,
    VITE_TFL_API: LIVE,
  }
  const built = spawnSync('node_modules/.bin/vite', ['build', '--outDir', BUILT, '--logLevel', 'warn'], {
    env,
    stdio: 'inherit',
  })
  if (built.status !== 0) throw new Error('The app did not build')
  const files = readdirSync(join(BUILT, 'assets')).filter((name) => name.endsWith('.js'))
  const code = files.map((name) => readFileSync(join(BUILT, 'assets', name), 'utf8')).join('\n')
  const found = OUTSIDE.filter((address) => code.includes(address))
  if (found.length > 0 || !code.includes(LIVE)) {
    throw new Error(
      `Not exploring: the built app would reach outside this computer (${found.join(', ') || 'no sample server'})`,
    )
  }
}

/** Serves the built app on this computer only, and waits until it answers. */
async function serveApp() {
  const server = spawn(
    'node_modules/.bin/vite',
    ['preview', '--outDir', BUILT, '--bypass-lock', '--host', '127.0.0.1', '--port', String(APP_PORT), '--strictPort'],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  )
  for (let tries = 0; tries < 50; tries++) {
    if (server.exitCode !== null) break
    const up = await fetch(ORIGIN).then(
      (response) => response.ok,
      () => false,
    )
    if (up) return server
    await new Promise((done) => setTimeout(done, 200))
  }
  server.kill()
  throw new Error(`The app did not start on ${ORIGIN}. Is something else using that port?`)
}

/** One run of Bombadil, which prints every step it takes. */
function bombadil(options) {
  /* Refused here as well as by having no option for it: only ever this computer. */
  if (new URL(ORIGIN).hostname !== '127.0.0.1') throw new Error('The explorer only runs against 127.0.0.1')
  /* GitHub's computers don't let Chrome build its sandbox. The only page it opens there is ours. */
  const browser = process.env.CI ? ['--headless', '--no-sandbox'] : ['--headless']
  const args = [
    '--yes',
    BOMBADIL,
    'browser',
    'test',
    ...browser,
    ...SCREEN,
    ...options,
    ORIGIN,
    'tests/explore/spec.ts',
  ]
  const env = {
    ...process.env,
    /* Bombadil brings no browser. This is the one the flows use, unless another is named. */
    CHROME: process.env.CHROME || chromium.executablePath(),
    /* The home's own time, wherever this runs. */
    TZ: 'Europe/London',
  }
  return new Promise((done) => {
    const run = spawn('npx', args, { env, stdio: 'inherit' })
    run.on('error', () => done(1))
    /* Stopped by a signal, it has no code: that is the tool failing, not a rule. */
    run.on('exit', (code) => done(code ?? 1))
  })
}

async function main() {
  const asked = request()
  build()
  mkdirSync(RESULTS, { recursive: true })
  const live = await serveLive(LIVE_PORT)
  let app
  try {
    app = await serveApp()
    if (asked.reproduce) return await bombadil(['--reproduce', asked.reproduce])
    const options = ['--time-limit', `${asked.seconds}s`, '--exit-on-violation', '--output-path', TRACE]
    let code = await bombadil([...options, '--output-path-overwrite'])
    /* 1 is the tool failing, such as the browser not starting: worth one more go. A broken rule (2) never is. */
    if (code === 1) {
      say('\nBombadil itself failed. Trying once more.\n')
      code = await bombadil([...options, '--output-path-overwrite'])
    }
    if (code === 2) {
      say(`\nA rule was broken. To see each step: npx ${BOMBADIL} browser inspect ${TRACE}`)
      say(`To repeat the steps: npm run explore -- --reproduce ${TRACE}`)
    }
    return code
  } finally {
    app?.kill()
    live.close()
    live.closeAllConnections()
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    say(error instanceof Error ? error.message : String(error))
    process.exit(1)
  },
)
