/**
 * What Bombadil is told about the phone app: what it may do, and what must hold whatever it does.
 * `run.mjs` starts it. Bombadil reads this file itself and supplies `@antithesishq/bombadil`, so the
 * package is not installed here and this file is not part of the type check.
 */
import { always, eventually, now } from '@antithesishq/bombadil'
import { actions, extract, registerCustomAction, weighted } from '@antithesishq/bombadil/browser'
import {
  back,
  clicks,
  forward,
  hovers,
  inputs,
  reload,
  scroll,
  waitOnce,
} from '@antithesishq/bombadil/browser/defaults/actions'

/* Bombadil's own rules: the page loads, nothing throws, and nothing is logged as an error. */
export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from '@antithesishq/bombadil/browser/defaults/properties'

/** What is on the screen, read after every action. */
const page = extract((state) => {
  const { document, window } = state
  const text = document.body.innerText
  const headings = Array.from(document.querySelectorAll('h1'), (heading) => heading.textContent)
  return {
    blank: text.trim() === '',
    /* The title of `src/shared/ErrorFallback.tsx`. */
    broken: headings.includes('Something went wrong'),
    tooWideBy: document.documentElement.scrollWidth - window.innerWidth,
    nonsense: /\bNaN\b|\bundefined\b|Invalid Date/.exec(text)?.[0] ?? null,
    onWall: window.location.pathname.startsWith('/wall'),
  }
})

/** The error page is never shown. */
export const neverShowsTheErrorPage = always(() => !page.current.broken)

/**
 * The page is never left blank. It is blank for a moment while it loads, at the start and after each
 * reload, so this allows five seconds.
 */
export const neverStaysBlank = always(
  now(() => page.current.blank).implies(eventually(() => !page.current.blank).within(5, 'seconds')),
)

/** Nothing is wider than the phone's screen. */
export const neverScrollsSideways = always(() => page.current.tooWideBy <= 0)

/** No sum or date that went wrong is shown as it is. The explorer never types these words itself. */
export const neverShowsNonsense = always(() => page.current.nonsense === null)

/** The text fields that can be typed in now: those in the open sheet, or else those on the screen. */
const fields = extract((state) => {
  const sheet = state.document.querySelector('[role=dialog]')
  const inputs = Array.from((sheet ?? state.document).querySelectorAll('input'))
  return {
    kinds: inputs
      .filter((input) => !input.disabled && ['text', 'search'].includes(input.type))
      .map((input) => (input.inputMode === 'decimal' ? 'amount' : 'words')),
    canSave: sheet?.querySelector('form button[type=submit]:not(:disabled)') != null,
  }
})

/* Values a person might type. None is a real name or place. */
const WORDS = ['Milk', 'Ramen night', 'Dentist', 'Groceries', 'Train tickets', 'Café — 2 flat whites', 'Bins out']
/* Amounts in pounds or in yen, a share larger than most costs, and two a form should turn down. */
const AMOUNTS = ['3', '12.50', '38.40', '0.01', '1200', '99999.99', '12.345', 'abc']

/**
 * Puts `text` in a field the way typing does, so the app's own checks run. Bombadil's `inputs` types
 * random letters and symbols, which rarely make an amount a form accepts, so without this it never
 * gets past the Money forms.
 */
const typeIn = registerCustomAction('typeIn', async (document, _window, index: number, text: string) => {
  const sheet = document.querySelector('[role=dialog]')
  const input = Array.from((sheet ?? document).querySelectorAll('input')).filter(
    (candidate) => !candidate.disabled && ['text', 'search'].includes(candidate.type),
  )[index]
  if (!input) throw new Error('The field is gone')
  input.focus()
  /* React only notices a value set through the element's own setter. */
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})

/** Presses the open sheet's Save or Add button. Among a sheet's many controls it is otherwise rarely the one picked. */
const saveSheet = registerCustomAction('saveSheet', async (document) => {
  const button = document.querySelector<HTMLButtonElement>('[role=dialog] form button[type=submit]:not(:disabled)')
  if (!button) throw new Error('Nothing to save')
  button.click()
})

const typeSensibly = actions(() =>
  fields.current.kinds.flatMap((kind, index) =>
    (kind === 'amount' ? AMOUNTS : WORDS).map((text) => typeIn(index, text)),
  ),
)
const save = actions(() => (fields.current.canSave ? [saveSheet()] : []))

/**
 * The wall is on the same address, under `/wall`, and is not a phone screen: it is drawn at a fixed
 * 1080 pixels and has its own flows. The links to it are left alone.
 */
const phoneClicks = clicks.filter(
  (action) => !(typeof action === 'object' && 'Click' in action && action.Click.fingerprint.href?.startsWith('/wall')),
)

/**
 * Everything the explorer may do on the phone. Bombadil's `viewports` is left out: it resizes the
 * window to tablet and desktop widths, which no phone does.
 */
export const explore = weighted([
  [100, phoneClicks],
  [30, typeSensibly],
  [20, save],
  [20, inputs],
  [20, scroll],
  [5, hovers],
  [5, back],
  [2, forward],
  [2, reload],
  [2, waitOnce],
]).when(() => !page.current.blank && !page.current.onWall)

/** While the page loads there is nothing to press, and Bombadil stops if it has nothing to do. */
export const waitForThePage = actions(() => (page.current.blank ? ['Wait'] : []))

/** Should it reach the wall anyway, by going forward in history, it comes straight back. */
export const leaveTheWall = actions(() => (page.current.onWall && !page.current.blank ? ['Back'] : []))
