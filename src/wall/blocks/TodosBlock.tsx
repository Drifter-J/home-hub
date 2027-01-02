import { memo, useState } from 'react'
import { dueLabel, forList, isOpen, listColour, listName } from '@/shared/data/todos'
import type { Todo, TodoList } from '@/shared/data/types'
import { isoDate } from '@/shared/dates'
import { cn } from '@/lib/utils'
import { LEAST_SHOWN, shareRoom } from '../shareRoom'

/** The wall's order, as `design/refresh.html` draws it: a list each, then the groceries. */
const WALL_LISTS: TodoList[] = ['mel', 'jay', 'shopping']

const colour = (value: string) => ({ '--c': value }) as React.CSSProperties

const pixels = (length: string) => Number.parseFloat(length)

/** How many to-dos each list on the card has room to show, by how tall each of them is drawn. */
function measure(card: HTMLElement): number[] {
  const lists = [...card.querySelectorAll<HTMLElement>(':scope > div')]
  const todos = lists.map((list) => list.querySelector('ul'))
  const { paddingTop, paddingBottom, rowGap } = getComputedStyle(card)
  const inside = card.clientHeight - pixels(paddingTop) - pixels(paddingBottom) - pixels(rowGap) * (lists.length - 1)
  /* What isn't to-dos: each list's name and the space under it, and the whole of an empty one. */
  const taken = lists.reduce((sum, list, place) => sum + list.offsetHeight - (todos[place]?.offsetHeight ?? 0), 0)
  const filled = todos.find((list) => list !== null)
  return shareRoom(
    todos.map((list) => [...(list?.querySelectorAll('li') ?? [])].map((todo) => todo.offsetHeight)),
    filled ? pixels(getComputedStyle(filled).rowGap) : 0,
    inside - taken,
  )
}

/** In `memo` so it is only drawn again when its data or the minute changes. See WallView. */
export const TodosBlock = memo(function TodosBlock({ now, todos }: { now: Date; todos: Todo[] }) {
  const today = isoDate(now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  /* How many each list shows, in the wall's order. Empty until the card is measured, which is before anyone sees it. */
  const [fits, setFits] = useState<number[]>([])

  /*
   * Measures the card after each drawing, before it is seen. Every to-do is drawn, those left out too, so the browser
   * can say how tall each one is. React calls this again each time the card is drawn, as it is a new function then.
   */
  const keepFilled = (card: HTMLElement) => {
    const fit = () => {
      const next = measure(card)
      setFits((was) => (was.join() === next.join() ? was : next))
    }
    fit()
    /* The card changes height when the quote comes or goes, and a to-do when its font arrives. */
    const sizes = new ResizeObserver(fit)
    for (const box of [card, ...card.querySelectorAll('li')]) sizes.observe(box)
    return () => sizes.disconnect()
  }

  return (
    <section ref={keepFilled} className="card todos" aria-label="To-dos">
      {WALL_LISTS.map((name, place) => {
        const list = forList(todos, name, startOfToday)
        const shown = fits[place] ?? LEAST_SHOWN
        return (
          <div key={name} style={colour(listColour[name])}>
            <header>
              <h2>{listName[name]}</h2>
              {list.length > shown && <i>+{list.length - shown} more</i>}
            </header>
            {list.length === 0 ? (
              <i>{name === 'shopping' ? 'Nothing to buy' : 'Nothing to do'}</i>
            ) : (
              <ul>
                {list.map((todo, index) => {
                  const due = todo.due && isOpen(todo) ? dueLabel(todo.due, today) : null
                  return (
                    <li key={todo.id} className={cn(!isOpen(todo) && 'done', index >= shown && 'left-out')}>
                      <span>{todo.title}</span>
                      {due && <small className={due.late ? 'late' : undefined}>{due.text}</small>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )
      })}
    </section>
  )
})
