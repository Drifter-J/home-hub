export type Owner = 'meldee' | 'jaye' | 'both'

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
