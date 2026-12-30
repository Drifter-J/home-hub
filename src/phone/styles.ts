import type { TodoList } from '@/shared/data/types'
import type { Owner } from '@/shared/people'

/** Whole class names, so Tailwind can find them. */
export const ownerText: Record<Owner, string> = { meldee: 'text-meldee', jaye: 'text-jaye', both: 'text-both' }
export const ownerBg: Record<Owner, string> = { meldee: 'bg-meldee', jaye: 'bg-jaye', both: 'bg-both' }
export const ownerBorder: Record<Owner, string> = { meldee: 'border-meldee', jaye: 'border-jaye', both: 'border-both' }
/** A plan not everyone has accepted yet: a dashed outline instead of a solid block. */
export const ownerTentative: Record<Owner, string> = {
  meldee: 'border-2 border-dashed border-meldee bg-background text-meldee',
  jaye: 'border-2 border-dashed border-jaye bg-background text-jaye',
  both: 'border-2 border-dashed border-both bg-background text-both',
}
export const listOwner = (list: TodoList): Owner => (list === 'shopping' ? 'both' : list)

/** A level-2 field: the page colour inside a card or sheet, 52px high. */
export const inputClass =
  'h-13 w-full rounded-xl border border-border-strong bg-background px-4 text-base text-foreground outline-none focus-visible:border-ring'

/** A level-1 surface. Use the `Card` part, or this on a link that is a whole card. */
export const cardClass = 'rounded-3xl border border-border bg-card p-4'
