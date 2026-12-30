export type Person = 'meldee' | 'jaye'
export type Owner = Person | 'both'

export const PEOPLE: Person[] = ['meldee', 'jaye']
export const OWNERS: Owner[] = ['meldee', 'jaye', 'both']

export const otherPerson = (person: Person): Person => (person === 'meldee' ? 'jaye' : 'meldee')

/** Which of the numbered colours in `index.css` is whose. The design system knows people only by these numbers. */
export const personNumber: Record<Person, number> = { meldee: 1, jaye: 2 }

export const ownerColour: Record<Owner, string> = {
  meldee: 'var(--person-1)',
  jaye: 'var(--person-2)',
  both: 'var(--shared)',
}

export const ownerName: Record<Owner, string> = {
  meldee: 'Meldee',
  jaye: 'Jaye',
  both: 'Both',
}

export const isPerson = (value: unknown): value is Person => value === 'meldee' || value === 'jaye'
export const isOwner = (value: unknown): value is Owner => isPerson(value) || value === 'both'
