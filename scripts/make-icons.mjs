/**
 * Draws the app's icons from the brand mark: `node scripts/make-icons.mjs`.
 * Run it again after changing the mark in `src/shared/BrandMark.tsx` or its colours in `src/index.css`.
 * It uses the browser the flows already use, so it needs no package of its own, and it is not part of the build.
 */
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const css = readFileSync('src/index.css', 'utf8')
/** The colours come from the same place as the app's, so the icons can't drift from it. */
const colour = (name) => {
  const found = new RegExp(`^\\s*--${name}:\\s*(#[0-9a-f]{6});`, 'm').exec(css)
  if (!found) throw new Error(`No colour called --${name} in src/index.css`)
  return found[1]
}

/* The same shapes as BrandMark.tsx. */
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 92 60">
  <circle cx="30" cy="30" r="30" fill="${colour('person-1')}"/>
  <circle cx="62" cy="30" r="30" fill="${colour('person-2')}"/>
  <path d="M46 4.623A30 30 0 0 1 46 55.377A30 30 0 0 1 46 4.623Z" fill="${colour('shared')}"/>
</svg>`

/* The mark is 58% of the icon's width, which keeps all of it inside the middle circle (80% across)
   that a phone may crop a maskable icon to. */
const page = `<!doctype html><style>
  html, body { margin: 0; height: 100%; background: ${colour('page')}; }
  body { display: grid; place-items: center; }
  svg { width: 58%; }
</style>${mark}`

const ICONS = [
  ['public/icon-192.png', 192],
  ['public/icon-512.png', 512],
  ['public/apple-touch-icon.png', 180],
]

const browser = await chromium.launch()
for (const [path, size] of ICONS) {
  const tab = await browser.newPage({ viewport: { width: size, height: size } })
  await tab.setContent(page)
  await tab.screenshot({ path })
  await tab.close()
  console.log(`${path}: ${size} × ${size}`)
}
await browser.close()
