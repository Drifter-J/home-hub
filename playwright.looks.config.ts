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
  /* `threshold` is twenty times stricter than Playwright's usual, which lets one grey turn into the next without a word.
     Not zero, as a few pixels on curved edges round differently from run to run. `maxDiffPixels` lets ten of them go
     further than that: too few for anyone to see, and fewer than any real change to a part would move. */
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 10, threshold: 0.01 } },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    timezoneId: 'Europe/London',
    locale: 'en-GB',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    contextOptions: { reducedMotion: 'reduce' },
    /* `--disable-lcd-text`: Chrome on Linux puts coloured fringes round letters, but not on a page with a blur. Without
       this, adding a blur anywhere changes the letters of the whole picture. Phones never draw the fringes.
       `--disable-partial-raster`: when part of a page changes, Chrome redraws only that part, over what it drew before.
       A curved edge that is redrawn in part comes out a shade different from one drawn whole, and which it is changes
       from run to run. With this, every part is drawn whole. */
    launchOptions: { args: ['--disable-lcd-text', '--disable-partial-raster'] },
  },
  webServer: {
    command: `vite preview --outDir dist-storybook --bypass-lock --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/iframe.html`,
    reuseExistingServer: false,
  },
})
