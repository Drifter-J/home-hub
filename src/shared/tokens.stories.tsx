import type { Meta, StoryObj } from '@storybook/react-vite'
import tokens from '../index.css?raw'

/** Read from index.css itself, so a new colour, corner or shadow shows up here without being listed. */
const block = (start: string) => tokens.split(`\n${start} {`)[1]?.split('\n}')[0] ?? ''
const valuesIn = (text: string) =>
  [...text.matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map(([, name = '', value = '']) => ({ name, value }))
const themeValues = (prefix: string) =>
  valuesIn(block('@theme inline')).filter(({ name }) => name.startsWith(`${prefix}-`))

const COLOURS = valuesIn(block(':root')).filter(({ name }) => name !== 'radius')

export default { title: 'Design values' } satisfies Meta

export const Colours: StoryObj = {
  render: () => (
    <ul className="grid grid-cols-2 gap-3">
      {COLOURS.map(({ name, value }) => (
        <li key={name} className="grid gap-2">
          <span className="h-13 rounded-xl border border-edge" style={{ backgroundColor: `var(--${name})` }} />
          <span className="text-label font-semibold">{name}</span>
          <span className="text-badge text-ink-quiet">{value}</span>
        </li>
      ))}
    </ul>
  ),
}

/** Whole class names, so Tailwind can find them. */
const SPACES = [
  { gap: 'gap-1', size: '4px', job: 'A heading and its detail' },
  { gap: 'gap-2', size: '8px', job: 'A label and its field, small choices in a row' },
  { gap: 'gap-3', size: '12px', job: 'Things in a card, or in a row' },
  { gap: 'gap-4', size: '16px', job: 'Fields in a form, cards on a screen, a card’s padding' },
  { gap: 'gap-6', size: '24px', job: 'A screen’s title and its cards' },
]

/** The only gaps there are. */
export const Spacing: StoryObj = {
  render: () => (
    <ul className="grid gap-4">
      {SPACES.map(({ gap, size, job }) => (
        <li key={gap} className="grid gap-1">
          <div aria-hidden="true" className={`flex ${gap}`}>
            <span className="h-11 w-16 rounded-lg bg-fill" />
            <span className="h-11 w-16 rounded-lg bg-fill" />
          </div>
          <span className="text-label font-semibold">{size}</span>
          <span className="text-label text-ink-quiet">{job}</span>
        </li>
      ))}
    </ul>
  ),
}

export const Corners: StoryObj = {
  render: () => (
    <ul className="grid grid-cols-2 gap-3">
      {themeValues('radius').map(({ name, value }) => (
        <li key={name} className="grid gap-2">
          <span className="h-15 border border-edge-strong bg-card" style={{ borderRadius: value }} />
          <span className="text-label font-semibold">{name}</span>
        </li>
      ))}
    </ul>
  ),
}

export const Shadows: StoryObj = {
  render: () => (
    <ul className="grid gap-4 py-2">
      {themeValues('shadow').map(({ name, value }) => (
        <li key={name} className="rounded-3xl border border-edge bg-card p-4" style={{ boxShadow: value }}>
          {name}
        </li>
      ))}
    </ul>
  ),
}
