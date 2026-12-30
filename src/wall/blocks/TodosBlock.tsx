import { memo } from 'react'
import { dueLabel, forList, isOpen } from '@/shared/data/todos'
import type { Todo } from '@/shared/data/types'
import { isoDate } from '@/shared/dates'
import { OWNERS, ownerColour, ownerName } from '@/shared/people'

/** Each person's list shows this many, then "+2 more", so three full lists and Shopping fit the card. */
const MAX_TODOS = 3

const colour = (value: string) => ({ '--c': value }) as React.CSSProperties

/** In `memo` so it is only drawn again when its data or the minute changes. See WallView. */
export const TodosBlock = memo(function TodosBlock({ now, todos }: { now: Date; todos: Todo[] }) {
  const today = isoDate(now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const shopping = todos.filter((t) => t.list === 'shopping' && isOpen(t)).length

  return (
    <section className="card todos" aria-label="To-dos">
      {OWNERS.map((owner) => {
        const list = forList(todos, owner, startOfToday)
        return (
          <div key={owner} style={colour(ownerColour[owner])}>
            <header>
              <h2>{ownerName[owner]}</h2>
              {list.length > MAX_TODOS && <i>+{list.length - MAX_TODOS} more</i>}
            </header>
            {list.length === 0 ? (
              <i>Nothing to do</i>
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
      {/* Shopping is counted, not listed: the list itself is for the phone in the shop. */}
      {shopping > 0 && (
        <div style={colour(ownerColour.both)}>
          <header>
            <h2>Shopping</h2>
          </header>
          <ul>
            <li>
              <span>{shopping === 1 ? '1 item' : `${shopping} items`}</span>
            </li>
          </ul>
        </div>
      )}
    </section>
  )
})
