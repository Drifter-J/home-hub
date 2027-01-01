import { appendFile, mkdir, writeFile } from 'node:fs/promises'
import type { TestInfo } from '@playwright/test'
import * as fc from 'fast-check'

/**
 * What every random test here shares: the seed, how many cases to try, the search for the shortest failing
 * case, and the report a person reads when one is found.
 *
 * `SEED=<seed> npm run test:fuzz` draws the same cases again, to replay a failure.
 * `RUNS=<number>` tries that many cases in all, instead of the usual number.
 * `SHOW=1` prints every case that passed, to see what is being tried.
 */
const fromEnv = (name: string) => (process.env[name] ? Number(process.env[name]) : undefined)

/** The config makes one up when none was given, so it is always there by the time a test runs. */
export const SEED = fromEnv('SEED') ?? 0
/** How many cases to try in all, when someone asked for a number of their own. */
export const RUNS = fromEnv('RUNS')
const SHOW = process.env.SHOW === '1'

/** Each test file splits its cases over this many tests, so several browsers work at once. */
export const LANES = 4

/** How long the search for a shorter failing case may go on. After that, the shortest found so far is reported. */
const SEARCH_MS = 60_000

/** The most lines of an error that go in the report. A failed check can print a whole page. */
const ERROR_LINES = 30

// oxlint-disable-next-line no-control-regex -- the colours Playwright puts in its errors, which a file can't show
const COLOURS = /\u001B\[[0-9;]*m/g

/** What one try of a case leaves behind. */
export interface Tried {
  /** Each thing it did, in words a person can follow. */
  did: string[]
  /** For a case that is a sequence: how many of its parts the try got through, the one that failed included. */
  reached: number
  /** Where to save a Playwright trace of the try, when one is wanted. */
  trace?: string
}

/** One try of a made-up case. It fills in `tried` as it goes, and throws when a rule is broken. */
export type Attempt<Case> = (made: Case, tried: Tried) => Promise<void>

/**
 * For a case that is a sequence of parts, such as actions: how to read the parts and put others in their place.
 * With this, a failing case is shortened by leaving parts out, which finds a short one far sooner than
 * fast-check can, as it knows which part failed. Without it, fast-check does the shortening.
 */
export interface Parts<Case, Part> {
  of: (made: Case) => Part[]
  put: (made: Case, parts: Part[]) => Case
}

/** How the report names what failed. The usual words are for a sequence of things a person does. */
export interface Wording {
  /** `The shortest sequence`, before "found that still fails". */
  smallest: string
  /** What to print for a case that left no lines behind. */
  nothing: string
  /** The heading over the error. */
  wrong: string
}
const FOR_A_SEQUENCE: Wording = {
  smallest: 'The shortest sequence',
  nothing: '(nothing: it failed on opening the app)',
  wrong: 'What went wrong after the last step:',
}

interface Failure<Case> {
  made: Case
  did: string[]
  error: unknown
}

const numbered = (did: string[]) => did.map((step, index) => `  ${index + 1}. ${step}`)

const words = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).replace(COLOURS, '').split('\n').slice(0, ERROR_LINES)

function report(
  name: string,
  lane: number,
  { did, error }: Failure<unknown>,
  finished: boolean,
  { smallest, nothing, wrong }: Wording,
): string {
  return [
    `${name}: a rule was broken (lane ${lane} of ${LANES}).`,
    `Replay it with: SEED=${SEED} npm run test:fuzz`,
    '',
    `${smallest} found that still fails${finished ? '' : ' (the search was stopped after a minute)'}:`,
    ...(did.length > 0 ? numbered(did) : [`  ${nothing}`]),
    '',
    wrong,
    ...words(error).map((line) => `  ${line}`),
  ].join('\n')
}

/**
 * Shortens a failing sequence: first to the part that failed, then by leaving out a half, a quarter and so on down
 * to one part at a time, keeping every cut after which it still fails. Answers the shortest it found, and whether
 * it finished before `until`.
 */
async function shorten<Case, Part>(
  failed: Failure<Case>,
  reached: number,
  attempt: Attempt<Case>,
  parts: Parts<Case, Part>,
  until: number,
): Promise<{ shortest: Failure<Case>; finished: boolean }> {
  let shortest = { ...failed, made: parts.put(failed.made, parts.of(failed.made).slice(0, reached)) }
  const failsWith = async (kept: Part[]): Promise<Failure<Case> | undefined> => {
    const made = parts.put(shortest.made, kept)
    const tried: Tried = { did: [], reached: 0 }
    try {
      await attempt(made, tried)
    } catch (error) {
      return { made: parts.put(made, kept.slice(0, tried.reached)), did: tried.did, error }
    }
  }
  let size = Math.ceil(parts.of(shortest.made).length / 2)
  while (size >= 1) {
    let cut = false
    for (let from = 0; from < parts.of(shortest.made).length;) {
      if (Date.now() > until) return { shortest, finished: false }
      const kept = parts.of(shortest.made)
      const shorter = await failsWith([...kept.slice(0, from), ...kept.slice(from + size)])
      if (shorter) {
        shortest = shorter
        cut = true
      } else from += size
    }
    /* One at a time is tried again for as long as it finds something to leave out. */
    if (size === 1 && !cut) break
    if (size > 1) size = Math.ceil(size / 2)
  }
  return { shortest, finished: true }
}

/**
 * Tries `runs` cases drawn from `cases`. When one fails, a shorter one that still fails is looked for, for up to
 * a minute. The shortest is then tried once more with a trace, written to the test's output folder with the
 * report, and the test fails with that report.
 */
export async function tryCases<Case, Part = never>(
  testInfo: TestInfo,
  {
    name,
    lane,
    runs,
    cases,
    attempt,
    parts,
    wording = FOR_A_SEQUENCE,
  }: {
    name: string
    lane: number
    runs: number
    cases: fc.Arbitrary<Case>
    attempt: Attempt<Case>
    parts?: Parts<Case, Part>
    wording?: Wording
  },
) {
  let found: Failure<Case> | undefined
  let reached = 0
  let failedAt: number | undefined
  let finished = true
  try {
    await fc.assert(
      fc.property(cases, async (made) => {
        /* Out of time: every further case passes untried, which ends fast-check's search with what it has. */
        if (failedAt !== undefined && Date.now() - failedAt > SEARCH_MS) {
          finished = false
          return
        }
        const tried: Tried = { did: [], reached: 0 }
        try {
          await attempt(made, tried)
          if (SHOW) console.warn([`Lane ${lane} tried:`, ...numbered(tried.did)].join('\n'))
        } catch (error) {
          /* fast-check only ever moves to a case that is smaller and still fails, so the last failure is the smallest. */
          found = { made, did: tried.did, error }
          reached = tried.reached
          failedAt ??= Date.now()
          throw error
        }
      }),
      /* Each lane draws different cases from the one seed. With parts to leave out, the shortening is done below. */
      { seed: SEED + lane, numRuns: runs, endOnFailure: parts !== undefined },
    )
  } catch (error) {
    /* Not one of ours: fast-check itself, or the browser, gave up. */
    if (!found) throw error
  }
  if (!found) return

  let shortest: Failure<Case> = found
  if (parts) ({ shortest, finished } = await shorten(found, reached, attempt, parts, Date.now() + SEARCH_MS))
  const text = report(name, lane, shortest, finished, wording)
  await mkdir(testInfo.outputDir, { recursive: true })
  await writeFile(testInfo.outputPath('failing-sequence.txt'), `${text}\n`)
  await testInfo.attach('failing-sequence', { body: text, contentType: 'text/plain' })
  /* Once more, to keep what it looked like. It fails again, which is the point. */
  await attempt(shortest.made, { did: [], reached: 0, trace: testInfo.outputPath('trace.zip') }).catch(() => {})
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n\`\`\`\n${text}\n\`\`\`\n`)
  throw new Error(text)
}
