import { test as base } from '@playwright/test'

export { expect } from '@playwright/test'

/**
 * One part of a flow, as a person would describe it: `title` names it and `description` says what happens.
 * Every flow is written in steps, so a failure names the part that broke.
 */
export type Step = (title: string, description: string, body: () => Promise<void>) => Promise<void>

export const test = base.extend<{ step: Step }>({
  // Playwright reads the names of the fixtures a fixture needs from this pattern. This one needs none.
  // oxlint-disable-next-line no-empty-pattern
  step: async ({}, provide) => {
    await provide((title, _description, body) => base.step(title, body))
  },
})
