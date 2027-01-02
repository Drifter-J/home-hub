import type { TodoList } from '@/shared/data/types'
import type { Station } from '@/shared/live/trains'
import type { Owner, Person } from '@/shared/people'

/** Whole class names, so Tailwind can find them. */
export const ownerText: Record<Owner, string> = { mel: 'text-person-1', jay: 'text-person-2', both: 'text-shared' }
export const ownerBg: Record<Owner, string> = { mel: 'bg-person-1', jay: 'bg-person-2', both: 'bg-shared' }
export const ownerBorder: Record<Owner, string> = {
  mel: 'border-person-1',
  jay: 'border-person-2',
  both: 'border-shared',
}
/** A badge that has to be noticed, filled with its owner's colour, such as how late a to-do is. */
export const ownerBadge: Record<Owner, string> = {
  mel: 'border-person-1 bg-person-1 text-page',
  jay: 'border-person-2 bg-person-2 text-page',
  both: 'border-shared bg-shared text-page',
}
/** What is owed, in the colour of whoever owes it. None when nobody does. Words beside it always say who owes. */
export const owingText = (owing: Person | null) => (owing ? ownerText[owing] : undefined)
/** A plan not everyone has accepted yet: a dashed outline instead of a solid block. */
export const ownerTentative: Record<Owner, string> = {
  mel: 'border-2 border-dashed border-person-1 bg-page text-person-1',
  jay: 'border-2 border-dashed border-person-2 bg-page text-person-2',
  both: 'border-2 border-dashed border-shared bg-page text-shared',
}
/** A plan on the Calendar: a tint of its owner's colour with a stronger edge, so the title stays off-white. */
export const ownerTint: Record<Owner, string> = {
  mel: 'border-person-1/45 bg-person-1/16',
  jay: 'border-person-2/45 bg-person-2/16',
  both: 'border-shared/45 bg-shared/16',
}
/** The same plan while not everyone has accepted: a dashed edge and no fill. */
export const ownerDashed: Record<Owner, string> = {
  mel: 'border-dashed border-person-1',
  jay: 'border-dashed border-person-2',
  both: 'border-dashed border-shared',
}
/**
 * A choice that has been picked: a tint with an edge of the same colour. A solid colour always means a button to press.
 * It needs a border to colour, so give the choice `border border-transparent` while it isn't picked.
 */
export const selectedClass = 'border-accent bg-accent/16 font-bold text-ink'
/** The same for a choice between people, each in their own colour. */
export const ownerSelected: Record<Owner, string> = {
  mel: 'border-person-1 bg-person-1/16 font-bold text-ink',
  jay: 'border-person-2 bg-person-2/16 font-bold text-ink',
  both: 'border-shared bg-shared/16 font-bold text-ink',
}
export const listOwner = (list: TodoList): Owner => (list === 'shopping' ? 'both' : list)

/**
 * A short piece of a train's line, as a map draws it: the Central is solid, and the Mildmay, like every Overground line,
 * is two stripes with white between. The line's name is always in words near it.
 */
export const lineTag: Record<Station['id'], string> = {
  central: 'bg-line-central',
  mildmay: 'border-t-12 border-double border-line-mildmay bg-ink',
}

/** A level-2 field: the page colour inside a card or sheet, as high as a button. */
export const inputClass = 'h-11 w-full rounded-lg border border-edge bg-page px-4 text-base text-ink focus-ring'

/** A level-1 surface. Use the `Card` part, or this on a link that is a whole card. */
export const cardClass = 'rounded-3xl border border-edge bg-card p-4'

/** A level-2 well: the page colour inside a card or sheet, holding rows that are each 44px high. */
export const wellClass = 'rounded-lg border border-edge bg-page px-4'
