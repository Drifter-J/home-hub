/** Every list shows this many, or all it has. Three in each fit even beside a quote: the sums are in `wall.css`. */
export const LEAST_SHOWN = 3

/**
 * Shares `room`, the height the to-dos card has for to-dos, between its lists, and says how many each can show.
 * `lists` is how tall each list's to-dos are, in order, and `gap` the space between two in a list.
 *
 * After the least each shows, the lists take turns to add one more, in the order given. A list with nothing more to
 * add, or whose next to-do is too tall for what is left, passes, so that the others can use the room.
 */
export function shareRoom(lists: number[][], gap: number, room: number): number[] {
  const shares = lists.map((heights) => ({ heights, shown: Math.min(LEAST_SHOWN, heights.length) }))
  let left = room
  for (const { heights, shown } of shares)
    heights.slice(0, shown).forEach((height, place) => (left -= place === 0 ? height : height + gap))

  let added = true
  while (added) {
    added = false
    for (const share of shares) {
      const next = share.heights[share.shown]
      if (next === undefined || next + gap > left) continue
      share.shown += 1
      left -= next + gap
      added = true
    }
  }
  return shares.map(({ shown }) => shown)
}
