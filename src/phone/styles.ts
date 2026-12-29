import type { TodoList } from '@/shared/data/types'
import type { Owner } from '@/shared/people'

/** Whole class names, so Tailwind can find them. */
export const ownerText: Record<Owner, string> = { meldee: 'text-meldee', jaye: 'text-jaye', both: 'text-both' }
export const ownerBg: Record<Owner, string> = { meldee: 'bg-meldee', jaye: 'bg-jaye', both: 'bg-both' }
export const ownerBorder: Record<Owner, string> = { meldee: 'border-meldee', jaye: 'border-jaye', both: 'border-both' }
export const listOwner = (list: TodoList): Owner => (list === 'shopping' ? 'both' : list)

export const inputClass =
  'min-h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground outline-none focus-visible:border-ring'
