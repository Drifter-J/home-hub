import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Checks the styling rules in .claude/rules/tailwind.md that the linter can't see. */
const ROOT = 'src'
const TOKENS = join(ROOT, 'index.css')
const GENERATED = join(ROOT, 'components', 'ui')

/** Everything that is drawn, shadcn/ui parts included. */
const everyFile = readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
  .map((f) => join(ROOT, f))
  .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f) && f !== TOKENS)
/** What we wrote ourselves. shadcn/ui parts keep some of their own habits, such as `dark:`. */
const files = everyFile.filter((f) => !f.startsWith(GENERATED))
/** The wall's test panel is drawn at the wall's fixed size, so it sets its text in pixels. */
const OWN_TEXT_SIZES = [join(ROOT, 'wall', 'WallTest.tsx')]

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|mauve|olive|mist|taupe'

const RULES: [name: string, pattern: RegExp][] = [
  ['a colour code outside index.css', /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgb|hsl|oklch)a?\(/i],
  [
    "one of Tailwind's own colours",
    new RegExp(`\\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to|shadow)-(?:${PALETTE})-\\d{2,3}\\b`),
  ],
  ['a class name built from pieces', /\b(?:bg|text|border|p[xytrbl]?|m[xytrbl]?|w|h|gap|grid-cols)-\$\{/],
  ['a `dark:` variant', /\bdark:/],
  ['`h-screen`', /\b(?:min-|max-)?h-screen\b/],
  ['`@apply`', /@apply\b/],
  ['a gap that is off the scale', /\bgap-(?!(?:[xy]-)?(?:1|2|3|4|6|px)(?![\w.]))/],
]

/** The names shadcn/ui and we used before colours were named by job. A part added by shadcn arrives with them. */
const OLD_COLOURS =
  'background|(?:card-|popover-|primary-|secondary-|muted-|accent-)?foreground|popover|primary|secondary|muted|destructive|border(?:-strong)?|input|disabled|ring|me|meldee|jaye|both'

/** The only parts that may be glass: the toast and the tab bar. `glass` itself is in index.css. */
const GLASS = [join(ROOT, 'phone', 'shell.tsx'), join(ROOT, 'phone', 'PhoneApp.tsx')]

/** Surfaces are solid, glass aside, and text sizes come from the scale. These hold for shadcn/ui parts too. */
const RULES_FOR_EVERY_FILE: [name: string, pattern: RegExp, allowed: string[]][] = [
  [
    'an old colour name',
    new RegExp(
      `(?<![\\w-])(?:bg|text|border|ring|fill|stroke|outline)-(?:${OLD_COLOURS})(?![\\w-])|var\\(--(?:${OLD_COLOURS})\\)`,
    ),
    [],
  ],
  ['glass or blur', /backdrop-blur|backdrop-filter|\bblur-(?:xs|sm|md|lg|xl|\dxl|\[)|filter:\s*blur/, []],
  ['the glass of the tab bar and toast', /(?<=["'`\s])glass(?=["'`\s])(?=[^\n]*["'`])/, GLASS],
  ['a focus style of its own', /\bfocus-visible[:/]/, []],
  ['a gradient', /\bbg-(?:gradient|linear|radial|conic)\b|(?:linear|radial|conic)-gradient\(/, []],
  ['a text size of its own', /\btext-\[(?:length:)?[\d.]/, OWN_TEXT_SIZES],
]

const problems = (text: string, pattern: RegExp) =>
  text.split('\n').flatMap((line, i) => (pattern.test(line) ? [i + 1] : []))

describe('design rules', () => {
  it('has files to check', () => expect(files.length).toBeGreaterThan(5))

  it.each(RULES)('no file uses %s', (_, pattern) => {
    const found = files.flatMap((f) => problems(readFileSync(f, 'utf8'), pattern).map((line) => `${f}:${line}`))
    expect(found).toEqual([])
  })

  it.each(RULES_FOR_EVERY_FILE)('no file uses %s', (_, pattern, allowed) => {
    const found = everyFile
      .filter((f) => !allowed.includes(f))
      .flatMap((f) => problems(readFileSync(f, 'utf8'), pattern).map((line) => `${f}:${line}`))
    expect(found).toEqual([])
  })

  /* A button's size comes from its tier, and its width from where it sits: `ButtonRow` shares a row out equally. */
  const SIZED_BUTTON =
    /<(?:Button|SelectTrigger)\b(?:=>|[^>])*?className=(?:"|\{[^}]*?')(?:[^"']*\s)?(?:(?:min-|max-)?[hw]|size|p[xytrbl]?|rounded|flex)-/g
  it('no screen gives a button a size of its own', () => {
    expect(files.filter((f) => readFileSync(f, 'utf8').match(SIZED_BUTTON))).toEqual([])
    const sized = ['<Button className="flex-1">', `<Button onClick={() => a()} className={cn(on && 'w-full')}>`]
    expect(sized.filter((text) => text.match(SIZED_BUTTON))).toEqual(sized)
    expect('<Button className="ml-auto">'.match(SIZED_BUTTON)).toBeNull()
  })

  it('catches what it should, and leaves tokens alone', () => {
    const patterns = [...RULES, ...RULES_FOR_EVERY_FILE].map(([, pattern]) => pattern)
    const caught = (text: string) => patterns.some((pattern) => pattern.test(text))
    const wrong = [
      'color: #fff',
      'bg-red-500',
      'rgba(0,0,0,.5)',
      '`p-${size}`',
      'dark:bg-input',
      'h-screen',
      '@apply p-4',
      'gap-3.5',
      'gap-[10px]',
      'supports-backdrop-filter:backdrop-blur-xs',
      'backdrop-filter: blur(4px)',
      'blur-sm',
      'className="rounded-xl glass px-4"',
      'bg-linear-to-b',
      'focus-visible:ring-3',
      'linear-gradient(red, blue)',
      'text-[13px]',
      'text-[0.8rem]',
      'bg-primary',
      'text-muted-foreground',
      'var(--border)',
    ]
    expect(wrong.filter((text) => !caught(text))).toEqual([])
    const fine = [
      'bg-person-1',
      'var(--stop)',
      'text-ink-quiet',
      'border-edge',
      '#root',
      'grid-cols-2',
      'gap-3',
      'onBlur={save}',
      'text-title',
      'text-[color:var(--c)]',
      'min-h-dvh',
    ]
    expect(fine.filter(caught)).toEqual([])
  })
})
