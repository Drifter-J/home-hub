import type { Meta, StoryObj } from '@storybook/react-vite'
import { HOME_MONEY, NEW_GROUP, TRIP, TRIP_MONEY } from '../../../.storybook/home'
import { focused } from '../../../.storybook/focused'
import { BottomSheet } from '../parts'
import { GroupButton, GroupForm, GroupList } from './MoneyGroups'

export default { title: 'Money groups' } satisfies Meta

const nothing = () => {}
const HOME = { name: 'Home', currency: 'GBP' } as const

/** On the Money screen: which group is showing. */
export const Button: StoryObj = { render: () => <GroupButton name="Home" onOpen={nothing} /> }

export const ButtonFocused: StoryObj = {
  ...Button,
  play: ({ canvas }) => focused(canvas.getByRole('button')),
}

/** A long name is cut short, and the arrow stays. */
export const ButtonLongName: StoryObj = {
  render: () => <GroupButton name="Two weeks around the north of Portugal" onOpen={nothing} />,
}

/** Home first, then the newest. Each has its own balance: owed, owing in two currencies, and settled. */
export const List: StoryObj = {
  render: () => (
    <BottomSheet open onClose={nothing} title="Groups">
      <GroupList
        groups={[HOME, NEW_GROUP, TRIP]}
        money={[...HOME_MONEY, ...TRIP_MONEY]}
        me="jaye"
        shown={undefined}
        onPick={nothing}
        onNew={nothing}
      />
    </BottomSheet>
  ),
}

/** With a group on screen, it can be changed from here. */
export const ListInAGroup: StoryObj = {
  render: () => (
    <BottomSheet open onClose={nothing} title="Groups">
      <GroupList
        groups={[HOME, TRIP]}
        money={[...HOME_MONEY, ...TRIP_MONEY]}
        me="jaye"
        shown={TRIP.id}
        onPick={nothing}
        onNew={nothing}
        onEdit={nothing}
      />
    </BottomSheet>
  ),
}

/** No name yet, so it can't be saved. */
export const NewGroup: StoryObj = {
  render: () => (
    <BottomSheet open onClose={nothing} title="New group">
      <GroupForm onSaved={nothing} />
    </BottomSheet>
  ),
}

/** Something is in it, so it can't be deleted. */
export const EditGroup: StoryObj = {
  render: () => (
    <BottomSheet open onClose={nothing} title="Edit group">
      <GroupForm group={TRIP} onSaved={nothing} onDeleted={nothing} />
    </BottomSheet>
  ),
}

export const EditEmptyGroup: StoryObj = {
  render: () => (
    <BottomSheet open onClose={nothing} title="Edit group">
      <GroupForm group={NEW_GROUP} empty onSaved={nothing} onDeleted={nothing} />
    </BottomSheet>
  ),
}
