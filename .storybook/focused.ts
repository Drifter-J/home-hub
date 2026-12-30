/** Focuses a part and marks it, so its ring is drawn even when the browser keeps the focus in Storybook's sidebar. */
export function focused(part: HTMLElement) {
  part.dataset.focused = ''
  part.focus()
}
