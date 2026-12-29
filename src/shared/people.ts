export type Person = 'meldee' | 'jaye'
export type Owner = Person | 'both'

export const PEOPLE: Person[] = ['meldee', 'jaye']
export const OWNERS: Owner[] = ['meldee', 'jaye', 'both']

export const otherPerson = (person: Person): Person => (person === 'meldee' ? 'jaye' : 'meldee')

export const ownerColour: Record<Owner, string> = {
  meldee: 'var(--meldee)',
  jaye: 'var(--jaye)',
  both: 'var(--both)',
}

export const ownerName: Record<Owner, string> = {
  meldee: 'Meldee',
  jaye: 'Jaye',
  both: 'Both',
}

export const isPerson = (value: unknown): value is Person => value === 'meldee' || value === 'jaye'
export const isOwner = (value: unknown): value is Owner => isPerson(value) || value === 'both'
