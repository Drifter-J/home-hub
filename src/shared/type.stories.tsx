import type { Meta, StoryObj } from '@storybook/react-vite'

/** Whole class names, so Tailwind can find them. */
const SCALE = [
  { size: 'text-wordmark', job: 'The app’s name, on the sign-in page only', sample: 'Home hub' },
  { size: 'text-figure', job: 'Figures', sample: '£38.40' },
  { size: 'text-title', job: 'Screen titles', sample: 'Calendar' },
  { size: 'text-sheet', job: 'Sheet titles', sample: 'Add a plan' },
  { size: 'text-base', job: 'Everything else in primary text', sample: 'Ramen night, 19:00' },
  { size: 'text-summary', job: 'Summaries', sample: 'Two plans today' },
  { size: 'text-label', job: 'Labels and details', sample: 'Starts' },
  { size: 'text-badge', job: 'Badges and hour marks', sample: 'Tomorrow' },
  { size: 'text-tab', job: 'Tab labels', sample: 'To-dos' },
]
const WEIGHTS = ['font-normal', 'font-medium', 'font-semibold', 'font-bold']

export default { title: 'Type' } satisfies Meta

export const Scale: StoryObj = {
  render: () => (
    <ul className="grid gap-4">
      {SCALE.map(({ size, job, sample }) => (
        <li key={size}>
          <p className={size}>{sample}</p>
          <p className="text-label text-muted-foreground">
            {size}: {job}
          </p>
        </li>
      ))}
    </ul>
  ),
}

export const Weights: StoryObj = {
  render: () => (
    <ul className="grid gap-3">
      {WEIGHTS.map((weight) => (
        <li key={weight} className={weight}>
          {weight}: Wednesday 30 December
        </li>
      ))}
    </ul>
  ),
}

/** Digits of one width, so times line up in a column. */
export const Numbers: StoryObj = {
  render: () => (
    <ul className="grid gap-1 text-sheet font-semibold tabular-nums">
      {['11:11', '08:45', '20:30', '£1,111.11', '£4,680.95'].map((number) => (
        <li key={number}>{number}</li>
      ))}
    </ul>
  ),
}
