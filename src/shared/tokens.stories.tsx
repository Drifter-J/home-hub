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
        <li key={name} className="grid gap-1.5">
          <span className="h-13 rounded-xl border border-border-strong" style={{ backgroundColor: `var(--${name})` }} />
          <span className="text-label font-semibold">{name}</span>
          <span className="text-badge text-muted-foreground">{value}</span>
        </li>
      ))}
    </ul>
  ),
}

export const Corners: StoryObj = {
  render: () => (
    <ul className="grid grid-cols-2 gap-3">
      {themeValues('radius').map(({ name, value }) => (
        <li key={name} className="grid gap-1.5">
          <span className="h-15 border border-input bg-card" style={{ borderRadius: value }} />
          <span className="text-label font-semibold">{name}</span>
        </li>
      ))}
    </ul>
  ),
}

export const Shadows: StoryObj = {
  render: () => (
    <ul className="grid gap-3.5 py-2">
      {themeValues('shadow').map(({ name, value }) => (
        <li key={name} className="rounded-3xl border border-border-strong bg-card p-4" style={{ boxShadow: value }}>
          {name}
        </li>
      ))}
    </ul>
  ),
}
