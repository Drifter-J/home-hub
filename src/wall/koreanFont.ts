/** Google serves it in about a hundred small pieces, and a browser only fetches those with a letter that is on screen. */
const NOTO_SANS_KR = 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400..700&display=swap'

/**
 * Starts loading the font `wall.css` names for Korean. Nothing waits for it: text shows in the browser's own font until
 * it arrives, and stays in that if it never does. It is not an `@import` in `wall.css`, as the wall would then not
 * open until Google had answered.
 */
export function loadKoreanFont() {
  const sheet = document.createElement('link')
  sheet.rel = 'stylesheet'
  sheet.href = NOTO_SANS_KR
  document.head.append(sheet)
}
