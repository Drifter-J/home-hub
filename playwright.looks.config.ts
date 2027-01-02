import { defineConfig } from '@playwright/test'

/** Its own port, apart from the flows' two. */
const PORT = 4182

/** The pictures in git are drawn by CI. A Mac draws letters slightly differently, so there it keeps its own. */
const SHARED = process.platform === 'linux'

/**
 * A picture of every story, compared with the last one that was accepted. `npm run test:looks` builds Storybook first.
 */
export default defineConfig({
  testDir: 'tests/looks',
  /* Not inside `test-results`, which the flows empty when they start. */
  outputDir: 'test-results-looks',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  /* A picture that differs only by chance doesn't stop everything being published. The log calls it "flaky", and on
     main the factory opens an issue for it: see `.github/factory/main-failed.sh`. */
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  snapshotPathTemplate: SHARED ? '{testDir}/pictures/{arg}{ext}' : '{testDir}/pictures-here/{arg}{ext}',
  /* In CI a story with no picture fails, rather than passing with a new one nobody has looked at. */
  updateSnapshots: process.env.CI ? 'none' : 'missing',
  /* Twenty times stricter than Playwright's usual, which lets one grey turn into the next without a word. Not zero, as
     a few pixels on curved edges round differently from run to run. */
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 0, threshold: 0.01 } },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    timezoneId: 'Europe/London',
    locale: 'en-GB',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    contextOptions: { reducedMotion: 'reduce' },
    /* Chrome on Linux puts coloured fringes round letters, but not on a page with a blur. Without this, adding a blur
       anywhere changes the letters of the whole picture. Phones never draw the fringes. */
    launchOptions: { args: ['--disable-lcd-text'] },
  },
  webServer: {
    command: `vite preview --outDir dist-storybook --bypass-lock --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/iframe.html`,
    reuseExistingServer: false,
  },
})
