import type { CSSProperties, ReactNode } from 'react'
import '../src/wall/wall.css'

/**
 * One of the wall's cards on its own, at the size the wall gives it. The wall's style sheet sizes its cards by the
 * rows of the whole wall, so this stands in for the wall with a single row: 200px for a card under the calendar, or
 * `height` for one from the row above them.
 */
export function WallPart({ height, width, children }: { height?: number; width?: number; children: ReactNode }) {
  const row: CSSProperties = height
    ? { height: height + 96, gridTemplateRows: 'minmax(0, 1fr)' }
    : { height: 'auto', gridTemplateRows: 'none' }
  return (
    <div className="wall" style={{ ...row, ...(width && { width: width + 96 }) }}>
      {children}
    </div>
  )
}

/** The height the calendar and to-dos have when the weather, trains and quote are all showing. */
export const TOP_ROW = 1060
/** And when there is no quote: its row and the space above it go to them. */
export const TOP_ROW_WITH_NO_QUOTE = TOP_ROW + 228
