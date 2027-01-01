import { within } from 'storybook/test'

/** Everything on the page, for a story that opens a sheet: sheets are drawn outside the story's own element. */
export const onPage = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body)

/**
 * A tap, as a finger makes it. The browser takes a story's click for the keyboard's, and would leave a focus ring
 * on what was pressed, which a finger never does.
 */
export async function tap(userEvent: { click: (target: Element) => Promise<void> }, target: HTMLElement) {
  await userEvent.click(target)
  target.blur()
}
