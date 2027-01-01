export type Person = 'mel' | 'jay'
export type Owner = Person | 'both'

export const PEOPLE: Person[] = ['mel', 'jay']
export const OWNERS: Owner[] = ['mel', 'jay', 'both']

export const otherPerson = (person: Person): Person => (person === 'mel' ? 'jay' : 'mel')

/** Which of the numbered colours in `index.css` is whose. The design system knows people only by these numbers. */
export const personNumber: Record<Person, number> = { mel: 1, jay: 2 }

export const ownerColour: Record<Owner, string> = {
  mel: 'var(--person-1)',
  jay: 'var(--person-2)',
  both: 'var(--shared)',
}

export const ownerName: Record<Owner, string> = {
  mel: 'Mel',
  jay: 'Jay',
  both: 'Both',
}

/**
 * The names the database, the server functions and the accounts' roles use for the two people. They are older
 * than the ones here, and stay as they are so that nothing saved has to change. Only `src/shared/data/` needs them.
 */
export const storedName = { mel: 'meldee', jay: 'jaye', both: 'both' } as const satisfies Record<Owner, string>

/** Reads either name: a copy saved on a device before the names changed still has the stored ones. */
export const personFrom = (value: unknown): Person | null =>
  PEOPLE.find((person) => value === person || value === storedName[person]) ?? null
export const ownerFrom = (value: unknown): Owner | null => (value === 'both' ? value : personFrom(value))
