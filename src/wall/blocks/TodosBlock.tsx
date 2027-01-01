import { memo } from 'react'
import { dueLabel, forList, isOpen, listColour, listName } from '@/shared/data/todos'
import type { Todo, TodoList } from '@/shared/data/types'
import { isoDate } from '@/shared/dates'

/** The wall's order, as `design/refresh.html` draws it: a list each, then the shopping. */
const WALL_LISTS: TodoList[] = ['meldee', 'jaye', 'shopping']

/**
 * Each list shows this many, then "+2 more". Three full lists fit the card with no quote on the wall. Beside a
 * quote the card is shorter, and the third to-do in a list gives up a line of its title: the sums are with the
 * to-dos' sizes in `wall.css`.
 */
const MAX_TODOS = 3

const colour = (value: string) => ({ '--c': value }) as React.CSSProperties

/** In `memo` so it is only drawn again when its data or the minute changes. See WallView. */
export const TodosBlock = memo(function TodosBlock({ now, todos }: { now: Date; todos: Todo[] }) {
  const today = isoDate(now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

  return (
    <section className="card todos" aria-label="To-dos">
      {WALL_LISTS.map((name) => {
        const list = forList(todos, name, startOfToday)
        return (
          <div key={name} style={colour(listColour[name])}>
            <header>
              <h2>{listName[name]}</h2>
              {list.length > MAX_TODOS && <i>+{list.length - MAX_TODOS} more</i>}
            </header>
            {list.length === 0 ? (
              <i>{name === 'shopping' ? 'Nothing to buy' : 'Nothing to do'}</i>
            ) : (
              <ul>
                {list.slice(0, MAX_TODOS).map((todo) => {
                  const due = todo.due && isOpen(todo) ? dueLabel(todo.due, today) : null
                  return (
                    <li key={todo.id} className={isOpen(todo) ? undefined : 'done'}>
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
