import type { Meta, StoryObj } from '@storybook/react-vite'
import { focused } from '../../.storybook/focused'
import { X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { TextField } from '@/shared/Field'
import { OWNERS, ownerName, PEOPLE, type Owner } from '@/shared/people'
import {
  AvatarLink,
  Badge,
  BottomSheet,
  ButtonRow,
  Card,
  CardHeader,
  CardStack,
  CardTitle,
  Empty,
  ScreenTitle,
  Segmented,
  Skeleton,
  SwipeRow,
  SwitchRow,
} from './parts'
import { cardClass, inputClass, wellClass } from './styles'

export default { title: 'Phone parts' } satisfies Meta

const TONES = ['plain', 'quiet', 'grey', 'solid', 'accent', 'delay', 'stop'] as const
const nothing = () => {}

function WhoChoice({ first }: { first: Owner }) {
  const [owner, setOwner] = useState(first)
  return (
    <Segmented
      label="Who"
      value={owner}
      onChange={setOwner}
      choices={OWNERS.map((value) => ({ value, label: ownerName[value], owner: value }))}
    />
  )
}

function TypedField({ label, first = '', placeholder }: { label: string; first?: string; placeholder?: string }) {
  const [value, setValue] = useState(first)
  return <TextField label={label} className={inputClass} value={value} onChange={setValue} placeholder={placeholder} />
}

function SplitChoice() {
  const [split, setSplit] = useState('half')
  return (
    <Segmented
      label="Split"
      value={split}
      onChange={setSplit}
      choices={[
        { value: 'half', label: 'Half each' },
        { value: 'other', label: 'Another way' },
      ]}
    />
  )
}

export const Badges: StoryObj = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      {TONES.map((tone) => (
        <Badge key={tone} tone={tone}>
          {tone}
        </Badge>
      ))}
      {OWNERS.map((owner) => (
        <Badge key={owner} tone={owner}>
          {ownerName[owner]}
        </Badge>
      ))}
    </div>
  ),
}

/** Side by side, buttons share the width equally. On its own, one fills its card. In a header, it is as wide as its words. */
export const ButtonWidths: StoryObj = {
  render: () => (
    <Card>
      <div className="flex items-center justify-between">
        <span className="font-semibold">Time</span>
        <Button variant="tertiary">15:00</Button>
      </div>
      <ButtonRow chips>
        {['30 min', '1 hr', '1.5 hr', '2 hr'].map((length) => (
          <Button key={length} variant="tertiary">
            {length}
          </Button>
        ))}
      </ButtonRow>
      <ButtonRow>
        <Button variant="secondary">Reset</Button>
        <Button>Done · 1 hr 15 min</Button>
      </ButtonRow>
      <Button variant="tertiary">Add time</Button>
    </Card>
  ),
}

/** Every control is 44px high, so any of them line up side by side. */
export const Heights: StoryObj = {
  render: () => (
    <div className="grid grid-cols-2 items-center gap-3">
      <Button>Main</Button>
      <Button variant="secondary">Second</Button>
      <Button variant="tertiary">Small</Button>
      <Button variant="quiet">Text only</Button>
      <input className={inputClass} defaultValue="Text field" aria-label="Text field" />
      <Button variant="tertiary" size="icon" aria-label="Close">
        <X aria-hidden="true" />
      </Button>
      <div className="col-span-2">
        <SplitChoice />
      </div>
    </div>
  ),
}

/** A choice of person takes that person's colour, and anything else the accent. Solid colour is only for buttons to press. */
export const Segments: StoryObj = {
  render: () => (
    <div className="grid gap-4">
      {OWNERS.map((owner) => (
        <WhoChoice key={owner} first={owner} />
      ))}
      <SplitChoice />
    </div>
  ),
}

/** A field that holds something has a cross to empty it. */
export const TextFields: StoryObj = {
  render: () => (
    <div className="grid gap-4">
      <TypedField label="To-do" first="Buy oat milk" />
      <TypedField label="Amount" placeholder="0.00" />
    </div>
  ),
}

export const FocusedTextField: StoryObj = {
  render: () => <TypedField label="To-do" />,
  play: ({ canvas }) => focused(canvas.getByLabelText('To-do')),
}

/** A card spaces what it holds, 12px apart, and a stack keeps its cards 16px apart. A screen sets neither. */
export const Cards: StoryObj = {
  render: () => (
    <CardStack>
      <Card>
        <CardTitle>Today</CardTitle>
        <p>Ramen night</p>
      </Card>
      <Card>
        <CardHeader title="Wall screen" detail="On at these times.">
          <Badge tone="quiet">Off</Badge>
        </CardHeader>
        <div className={wellClass}>
          <p className="flex h-13 items-center">A row in a well</p>
        </div>
      </Card>
      <Empty>No more plans today</Empty>
    </CardStack>
  ),
}

export const ScreenHeader: StoryObj = {
  render: () => (
    <ScreenTitle
      summary="Two plans today"
      action={PEOPLE.slice(-1).map((person) => (
        <AvatarLink key={person} me={person} />
      ))}
    >
      Home
    </ScreenTitle>
  ),
}

export const Loading: StoryObj = {
  render: () => (
    <div className="grid gap-3">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-13 w-full" />
    </div>
  ),
}

export const Sheet: StoryObj = {
  render: () => (
    <BottomSheet open onClose={nothing} title="Delete this plan?" note="It also leaves Google Calendar.">
      <ButtonRow>
        <Button variant="secondary">Keep it</Button>
        <Button>Delete</Button>
      </ButtonRow>
    </BottomSheet>
  ),
}

/** On and off, as the rows of a well. */
export const SwitchRows: StoryObj = {
  render: () => (
    <div className={wellClass}>
      <SwitchRow label="All day" checked onChange={nothing} className="border-b border-edge" />
      <SwitchRow label="Enter into calendar?" checked={false} onChange={nothing} />
    </div>
  ),
}

const swipeRow = (
  <ul className={cardClass}>
    <li>
      <SwipeRow name="Groceries" onDelete={nothing}>
        <p className="flex h-16 items-center justify-between gap-3">
          <span className="font-semibold">Groceries</span>
          <span className="tabular-nums">£64.20</span>
        </p>
      </SwipeRow>
    </li>
  </ul>
)

/** Looks like any other row until it is swiped. */
export const SwipeRowClosed: StoryObj = { render: () => swipeRow }

/** Swiped left, or reached with the keyboard: the button that deletes the row. */
export const SwipeRowOpen: StoryObj = {
  render: () => swipeRow,
  play: ({ canvas }) => canvas.getByRole('button', { name: 'Delete Groceries' }).scrollIntoView(),
}
