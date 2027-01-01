import { defineConfig } from '@playwright/test'

/** Its own port, apart from the flows' four, the looks' (4182) and the sync test's (4183). */
const PORT = 4187
/** A second build that asks a pretend server, for a wall whose home is kept with an account. See `tests/fuzz/wall/open.ts`. */
const ACCOUNT_PORT = 4188

/*
 * Every run draws its sequences from one seed. Without `SEED=<number>` a new one is made up here, once, and
 * handed to the tests through the environment, so every lane and the report agree on it.
 */
process.env.SEED ||= String(Math.floor(Math.random() * 2 ** 31))

/**
 * The random tests: fast-check makes up sequences of things a person does on the phone, and households for the
 * wall to draw. Playwright performs or draws them, and the rules in `tests/fuzz/` are checked after every one.
 * They run against a build that keeps everything in the test browser, or one whose server is pretend, so they
 * never touch the real database. Not part of the flows, coverage or the tutorials.
 */
export default defineConfig({
  testDir: 'tests/fuzz',
  /* Not inside `test-results`, which the flows empty when they start. */
  outputDir: 'test-results-fuzz',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  /* One test tries many sequences, and after a failure looks for the shortest one. Each has its own, shorter limits. */
  timeout: 15 * 60_000,
  expect: { timeout: 5_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    /* The home's own time and language, wherever the tests run. */
    timezoneId: 'Europe/London',
    locale: 'en-GB',
  },
  /* Each project has its own folder and screen. `tests/fuzz/fuzz.ts` is shared. */
  projects: [
    {
      name: 'phone',
      testMatch: 'phone/**/*.spec.ts',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    /* The wall is a full HD screen hung upright. */
    {
      name: 'wall',
      testMatch: 'wall/**/*.spec.ts',
      use: { viewport: { width: 1080, height: 1920 } },
      metadata: { accountURL: `http://127.0.0.1:${ACCOUNT_PORT}` },
    },
  ],
  webServer: [
    {
      command: `tsc -b && vite build --outDir dist-test-fuzz && vite preview --outDir dist-test-fuzz --bypass-lock --host 127.0.0.1 --port ${PORT} --strictPort`,
      env: { VITE_LOCAL_ONLY: '1' },
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `vite build --outDir dist-test-fuzz-account && vite preview --outDir dist-test-fuzz-account --bypass-lock --host 127.0.0.1 --port ${ACCOUNT_PORT} --strictPort`,
      env: { VITE_LOCAL_ONLY: '', VITE_SUPABASE_URL: 'https://hub.example.test', VITE_SUPABASE_KEY: 'placeholder' },
      url: `http://127.0.0.1:${ACCOUNT_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
