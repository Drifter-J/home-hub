// Gathers the videos that `npm run tutorial` saved into one page, tutorials/tutorials.html, that plays
// them in order with a heading each. The videos are held inside the page, so the one file can be sent
// to someone or opened from a pull request with nothing else beside it.
// With `--site` it writes tutorials/index.html instead, which plays the video files beside it. That is the form
// CI publishes: Cloudflare takes files of up to 25 MiB, and the one file is about twice that.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const DIR = 'tutorials'
const SITE = process.argv.includes('--site')
/** The order a new person would want them in. Any video not named here follows, by name. */
const ORDER = [
  'phone-asks-who-is-using-the-phone-then-opens-home',
  'phone-home-shows-what-to-wear-and-the-next-trains',
  'phone-keep-to-dos-and-a-shopping-list',
  'phone-add-plans-to-the-calendar',
  'phone-change-or-delete-a-plan',
  'phone-look-at-other-days',
  'phone-connect-google-calendar',
  'phone-open-plans-that-came-from-google-calendar',
  'phone-share-costs-and-settle-up',
  'phone-split-a-cost-another-way',
  'phone-look-back-at-an-entry-and-delete-it',
  'phone-choose-when-the-wall-is-on',
  'wall-the-wall-shows-what-the-phones-add-but-never-money',
  'wall-the-wall-turns-itself-on-and-off',
]

const place = (name) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length)
const names = readdirSync(DIR)
  .filter((file) => file.endsWith('.webm'))
  .map((file) => file.slice(0, -'.webm'.length))
  .sort((a, b) => place(a) - place(b) || a.localeCompare(b))
if (names.length === 0) throw new Error(`No videos in ${DIR}/. Run the tutorials first.`)

/** `phone-add-plans-to-the-calendar` becomes "Add plans to the calendar", under "On the phone". */
const title = (name) => {
  const words = name.replace(/^[a-z]+-/, '').replace(/-/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
const source = (name) =>
  SITE
    ? `data-file="${name}.webm"`
    : `src="data:video/webm;base64,${readFileSync(`${DIR}/${name}.webm`).toString('base64')}"`
const video = (name) => `
    <section>
      <h3>${title(name)}</h3>
      <video controls preload="metadata" ${source(name)}></video>
    </section>`
const group = (heading, prefix) => {
  const mine = names.filter((name) => name.startsWith(prefix))
  return mine.length === 0 ? '' : `\n    <h2>${heading}</h2>${mine.map(video).join('')}`
}

/** Cloudflare only sends whole files, and a browser can't skip through a video it can't ask for in parts.
 * So the page fetches each one whole, in order, and plays that copy. */
const script = `
    <script type="module">
      for (const video of document.querySelectorAll('video')) {
        try {
          const answer = await fetch(video.dataset.file)
          if (answer.ok) video.src = URL.createObjectURL(await answer.blob())
        } catch {
          // One that didn't arrive stays empty. Loading the page again fetches it again.
        }
      }
    </script>`

writeFileSync(
  `${DIR}/${SITE ? 'index' : 'tutorials'}.html`,
  `<!doctype html>
<html lang="en-GB">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Home hub: how to use it</title>
    <style>
      body { margin: 0 auto; max-width: 44rem; padding: 1.5rem; background: black; color: white; font: 1rem/1.5 system-ui, sans-serif; }
      h1 { font-size: 2rem; letter-spacing: -0.02em; }
      h2 { margin-top: 3rem; padding-bottom: 0.5rem; border-bottom: 1px solid gray; }
      h3 { margin-top: 2rem; font-weight: 600; }
      p { color: silver; }
      video { display: block; max-width: 100%; max-height: 80vh; border: 1px solid gray; border-radius: 0.75rem; }
    </style>
  </head>
  <body>
    <h1>Home hub: how to use it</h1>
    <p>Each video is the app being used for real, recorded by its own tests. Everything in them is sample data.</p>${group('On the phone', 'phone-')}${group('On the wall', 'wall-')}${SITE ? script : ''}
  </body>
</html>
`,
)
