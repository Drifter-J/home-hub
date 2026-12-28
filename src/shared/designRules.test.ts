import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Checks the styling rules in .claude/rules/tailwind.md that the linter can't see. */
const ROOT = 'src'
const TOKENS = join(ROOT, 'index.css')
const GENERATED = join(ROOT, 'components', 'ui')

const files = readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
  .map((f) => join(ROOT, f))
  .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f) && f !== TOKENS && !f.startsWith(GENERATED))

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|mauve|olive|mist|taupe'

const RULES: [name: string, pattern: RegExp][] = [
  ['a colour code outside index.css', /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgb|hsl|oklch)a?\(/i],
  [
    "one of Tailwind's own colours",
    new RegExp(`\\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to|shadow)-(?:${PALETTE})-\\d{2,3}\\b`),
  ],
  ['a class name built from pieces', /\b(?:bg|text|border|p[xytrbl]?|m[xytrbl]?|w|h|gap|grid-cols)-\$\{/],
]

const problems = (text: string, pattern: RegExp) =>
  text.split('\n').flatMap((line, i) => (pattern.test(line) ? [i + 1] : []))

describe('design rules', () => {
  it('has files to check', () => expect(files.length).toBeGreaterThan(5))

  it.each(RULES)('no file uses %s', (_, pattern) => {
    const found = files.flatMap((f) => problems(readFileSync(f, 'utf8'), pattern).map((line) => `${f}:${line}`))
    expect(found).toEqual([])
  })

  it('catches what it should, and leaves tokens alone', () => {
    const caught = (text: string) => RULES.some(([, pattern]) => pattern.test(text))
    expect(['color: #fff', 'bg-red-500', 'rgba(0,0,0,.5)', '`p-${size}`'].map(caught)).toEqual([true, true, true, true])
    expect(['bg-jaye', 'var(--stop)', 'text-muted-foreground', '#root', 'grid-cols-2'].map(caught)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ])
  })
})
