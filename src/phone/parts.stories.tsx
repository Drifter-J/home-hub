import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { OWNERS, ownerName, PEOPLE, type Owner } from '@/shared/people'
import {
  AvatarLink,
  Badge,
  BottomSheet,
  Card,
  CardHeading,
  CardTitle,
  Empty,
  Field,
  ScreenTitle,
  Segmented,
  Skeleton,
} from './parts'
import { inputClass, wellClass } from './styles'

export default { title: 'Phone parts' } satisfies Meta

const TONES = ['plain', 'quiet', 'grey', 'solid', 'me', 'delay', 'stop'] as const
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

function SplitChoice() {
  const [split, setSplit] = useState('half')
  return (
    <Segmented
      label="Split"
      heading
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
    </div>
  ),
}

/** A choice of person takes that person's colour. Anything else is off-white. */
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

export const TextFields: StoryObj = {
  render: () => (
    <div className="grid gap-4">
      <Field label="To-do">
        <input className={inputClass} defaultValue="Buy oat milk" />
      </Field>
      <Field label="Amount">
        <input className={inputClass} placeholder="0.00" />
      </Field>
    </div>
  ),
}

export const FocusedTextField: StoryObj = {
  render: () => (
    <Field label="To-do">
      <input className={inputClass} />
    </Field>
  ),
  play: ({ canvas }) => canvas.getByLabelText('To-do').focus(),
}

export const Cards: StoryObj = {
  render: () => (
    <div className="grid gap-3.5">
      <Card>
        <CardTitle>Today</CardTitle>
        <p>Ramen night</p>
      </Card>
      <Card>
        <CardHeading>Wall screen</CardHeading>
        <p className="text-label text-ink-quiet">On at these times.</p>
        <div className={wellClass}>
          <p className="flex h-13 items-center">A row in a well</p>
        </div>
      </Card>
      <Empty>No more plans today</Empty>
    </div>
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
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1">
          Keep it
        </Button>
        <Button className="flex-1">Delete</Button>
      </div>
    </BottomSheet>
  ),
}
