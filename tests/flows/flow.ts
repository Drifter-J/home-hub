import { test as base, type Page } from '@playwright/test'
import { serveLive, type Live } from './live.ts'

export { expect } from '@playwright/test'

/**
 * One part of a flow, as a person would describe it: `title` names it and `description` says what happens.
 * Every flow is written in steps, so a failure names the part that broke.
 */
export type Step = (title: string, description: string, body: () => Promise<void>) => Promise<void>

interface Flow {
  step: Step
  /** Whether weather and trains answer. Change it for a file or a group with `test.use({ live: 'down' })`. */
  live: Live
  servedLive: void
}

export const test = base.extend<Flow>({
  // Playwright reads the names of the fixtures a fixture needs from this pattern. This one needs none.
  // oxlint-disable-next-line no-empty-pattern
  step: async ({}, provide) => {
    await provide((title, _description, body) => base.step(title, body))
  },
  live: ['working', { option: true }],
  /* Every flow gets its weather and trains from `live.ts`, never from the internet. */
  servedLive: [
    async ({ context, live }, provide) => {
      await serveLive(context, live)
      await provide()
    },
    { auto: true },
  ],
})

export type Person = 'Meldee' | 'Jaye'

/** Opens the app the way a phone does the first time: it asks who is using it, then shows Home. */
export async function openPhone(page: Page, as: Person = 'Jaye') {
  await page.goto('/')
  await page.getByRole('button', { name: as }).click()
}
