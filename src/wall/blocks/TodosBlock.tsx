import { memo } from 'react'
import { dueLabel, forList, isOpen } from '@/shared/data/todos'
import type { Todo } from '@/shared/data/types'
import { isoDate } from '@/shared/dates'
import { OWNERS, ownerColour, ownerName } from '@/shared/people'

const MAX_TODOS = 4

/** In `memo` so it is only drawn again when its data or the minute changes. See WallView. */
export const TodosBlock = memo(function TodosBlock({ now, todos }: { now: Date; todos: Todo[] }) {
  const today = isoDate(now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const shopping = todos.filter((t) => t.list === 'shopping' && isOpen(t)).length

  return (
    <section className="todos" aria-label="To-dos">
      {OWNERS.map((owner) => {
        const list = forList(todos, owner, startOfToday)
        const showShopping = owner === 'both' && shopping > 0
        const room = MAX_TODOS - (showShopping ? 1 : 0)
        return (
          <div key={owner} style={{ '--c': ownerColour[owner] } as React.CSSProperties}>
            <h2>{ownerName[owner]}</h2>
            <ul>
              {showShopping && (
                <li>
                  Shopping
                  <small>{shopping === 1 ? '1 item' : `${shopping} items`}</small>
                </li>
              )}
              {list.slice(0, room).map((todo) => {
                const due = todo.due && isOpen(todo) ? dueLabel(todo.due, today) : null
                return (
                  <li key={todo.id} className={isOpen(todo) ? undefined : 'done'}>
                    {todo.title}
                    {due && <small className={due.late ? 'late' : undefined}>{due.text}</small>}
                  </li>
                )
              })}
            </ul>
            {list.length > room && <i>+{list.length - room} more</i>}
            {list.length === 0 && !showShopping && <i>Nothing to do</i>}
          </div>
        )
      })}
    </section>
  )
})
