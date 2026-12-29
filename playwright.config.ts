import { defineConfig } from '@playwright/test'

/**
 * `npm run coverage` sets this. The flows then use the development server, which serves each source file on its
 * own, so what they ran can be matched to the source.
 */
const COVERAGE = process.env.COVERAGE === '1'

/** Its own port, so the flows never meet a wall or dev server that is already running. */
const PORT = COVERAGE ? 4190 : 4180
/** A second build that asks a pretend server, for flows that need an account. See `tests/flows/account.ts`. */
const SHARED_PORT = COVERAGE ? 4191 : 4181

/** `npm run tutorial` sets this. The flows then run slowly and save their own videos: see `tests/flows/flow.ts`. */
const TUTORIAL = process.env.TUTORIAL === '1'

/**
 * The browser flows: the app driven the way a person would, phone and wall.
 * They run against a build that keeps everything in the test browser, or one whose server is pretend,
 * so they never touch the real database.
 */
export default defineConfig({
  testDir: 'tests/flows',
  outputDir: 'test-results',
  fullyParallel: true,
  /* A stray `test.only` must not make the other flows pass by not running. */
  forbidOnly: Boolean(process.env.CI),
  /* A tutorial pauses to be watched, and two at once is as many as record smoothly. */
  timeout: TUTORIAL ? 180_000 : 30_000,
  ...(TUTORIAL && { workers: 2 }),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    /* The home's own time and language, wherever the tests run. */
    timezoneId: 'Europe/London',
    locale: 'en-GB',
    /* What a failed flow looked like, step by step. */
    trace: TUTORIAL ? 'off' : 'retain-on-failure',
    video: TUTORIAL ? 'off' : 'retain-on-failure',
  },
  projects: [
    {
      name: 'phone',
      testMatch: 'phone/**/*.spec.ts',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    /* The wall is a full HD screen hung upright. */
    { name: 'wall', testMatch: 'wall/**/*.spec.ts', use: { viewport: { width: 1080, height: 1920 } } },
  ],
  webServer: [
    {
      command: COVERAGE
        ? `vite --bypass-lock --host 127.0.0.1 --port ${PORT} --strictPort`
        : `tsc -b && vite build --outDir dist-test && vite preview --outDir dist-test --bypass-lock --host 127.0.0.1 --port ${PORT} --strictPort`,
      env: { VITE_LOCAL_ONLY: '1' },
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: COVERAGE
        ? `vite --bypass-lock --host 127.0.0.1 --port ${SHARED_PORT} --strictPort`
        : `vite build --outDir dist-test-shared && vite preview --outDir dist-test-shared --bypass-lock --host 127.0.0.1 --port ${SHARED_PORT} --strictPort`,
      env: { VITE_LOCAL_ONLY: '', VITE_SUPABASE_URL: 'https://hub.example.test', VITE_SUPABASE_KEY: 'placeholder' },
      url: `http://127.0.0.1:${SHARED_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
