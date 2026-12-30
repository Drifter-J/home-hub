import { Check, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { doneToday, dueLabel, dueTodayOrLate, forList, isOpen, listName, LISTS } from '@/shared/data/todos'
import { useHub } from '@/shared/data/store'
import type { Todo, TodoList } from '@/shared/data/types'
import type { Person } from '@/shared/people'
import { isoDate, type IsoDate } from '@/shared/dates'
import { useNow } from '@/shared/useNow'
import { deleteTodo, saveTodo, tickTodo } from '../actions'
import { Badge, BottomSheet, ButtonRow, CardStack, Empty, Field, ScreenTitle, Segmented, SwipeRow } from '../parts'
import { DateField } from '../pickers/DateField'
import { cardClass, inputClass, listOwner, ownerBorder, ownerText } from '../styles'
import { todosSummary } from '../summary'
import { useSay } from '../route'

/** One to-do, on its own list, under Done today and on Home. Without `onOpen` it can be ticked but not changed or deleted. */
export function TodoRow({
  todo,
  today,
  showList,
  onOpen,
}: {
  todo: Todo
  today: IsoDate
  showList?: boolean
  onOpen?: () => void
}) {
  const say = useSay()
  const owner = listOwner(todo.list)
  const open = isOpen(todo)
  const due = todo.due && open ? dueLabel(todo.due, today) : null
  const tick = () => {
    tickTodo(todo.id, open, say, open ? 'Done' : undefined)
  }
  const words = (
    <>
      <span className={cn('min-w-0 flex-1 wrap-anywhere', !open && 'text-ink-quiet line-through')}>{todo.title}</span>
      {showList && <span className={cn('text-label font-semibold', ownerText[owner])}>{listName[todo.list]}</span>}
      {due && <Badge tone={due.late ? 'solid' : 'grey'}>{due.text}</Badge>}
    </>
  )
  const wordsClass = 'flex min-h-13 min-w-0 flex-1 items-center gap-3 py-2 text-left'
  const row = (
    <div className="flex items-center gap-1">
      {/* The circle is 26px, in a 44px button pulled left so the circle sits on the card's edge. */}
      <button
        type="button"
        onClick={tick}
        aria-label={open ? `Tick off ${todo.title}` : `Untick ${todo.title}`}
        className="-ml-2.25 grid size-11 shrink-0 place-content-center rounded-full focus-ring-inside active:opacity-60"
      >
        {open ? (
          <span className={cn('size-6.5 rounded-full border-2', ownerBorder[owner])} />
        ) : (
          <span className="grid size-6.5 place-content-center rounded-full bg-edge-strong">
            <Check aria-hidden="true" strokeWidth={3} className="size-3.5" />
          </span>
        )}
      </button>
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={cn(wordsClass, 'rounded-md focus-ring-inside active:opacity-60')}
        >
          {words}
        </button>
      ) : (
        <div className={wordsClass}>{words}</div>
      )}
    </div>
  )
  return (
    /* A finished one fades in crossed out, unless Reduce Motion is on. */
    <li className={cn('border-b border-edge last:border-b-0', !open && 'fade-in motion-safe:animate-in')}>
      {onOpen ? (
        <SwipeRow name={todo.title} onDelete={() => deleteTodo(todo.id, say, 'Deleted')}>
          {row}
        </SwipeRow>
      ) : (
        row
      )}
    </li>
  )
}

/**
 * The one sheet that adds and changes. Without `todo` it adds, starting on your own list. The list comes first,
 * because the rest follows it: the shopping list holds items, which have no date.
 */
function TodoSheet({ todo, me, onClose }: { todo?: Todo; me: Person; onClose: () => void }) {
  const say = useSay()
  const [title, setTitle] = useState(todo?.title ?? '')
  const [due, setDue] = useState(todo?.due)
  const [list, setList] = useState<TodoList>(todo?.list ?? me)
  const shopping = list === 'shopping'
  /* A to-do always keeps a name: one that is being changed falls back to the name it had. */
  const name = title.trim() || todo?.title
  const save = () => {
    if (!name) return
    const { due: _old, ...rest }: Partial<Todo> = todo ?? {}
    saveTodo({ ...rest, list, title: name, ...(due && !shopping && { due }) }, say)
    /* Shopping is added several items at a time, so the sheet stays open for the next one. */
    if (todo || !shopping) onClose()
    else setTitle('')
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <Segmented
        label="List"
        value={list}
        onChange={setList}
        choices={LISTS.map((value) => ({ value, label: listName[value], owner: listOwner(value) }))}
      />
      <Field label={shopping ? 'Item' : 'To-do'}>
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} enterKeyHint="done" />
      </Field>
      {!shopping && (
        <Field label="Due">
          <DateField label="Due" value={due} onChange={setDue} onClear={() => setDue(undefined)} />
        </Field>
      )}
      {todo ? (
        <ButtonRow>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              deleteTodo(todo.id, say, 'Deleted')
              onClose()
            }}
          >
            Delete
          </Button>
          <Button type="submit">Save</Button>
        </ButtonRow>
      ) : (
        <Button type="submit" disabled={!name}>
          {shopping ? 'Add item' : 'Add to-do'}
        </Button>
      )}
    </form>
  )
}

/** One list: its name in its colour, how much is left on it, and what that is. */
function ListCard({
  list,
  todos,
  today,
  onOpen,
}: {
  list: TodoList
  todos: Todo[]
  today: IsoDate
  onOpen: (id: string) => void
}) {
  return (
    <section aria-label={listName[list]} className="grid gap-2 pt-1">
      <h2 className="px-1 text-label font-semibold text-ink-quiet">
        <span className={cn('font-bold', ownerText[listOwner(list)])}>{listName[list]}</span> · {todos.length}
      </h2>
      {todos.length === 0 ? (
        <Empty>{list === 'shopping' ? 'Nothing to buy' : 'Nothing to do'}</Empty>
      ) : (
        <ul className={cn(cardClass, 'py-1')}>
          {todos.map((todo) => (
            <TodoRow key={todo.id} todo={todo} today={today} onOpen={() => onOpen(todo.id)} />
          ))}
        </ul>
      )}
    </section>
  )
}

/** Every list on one page, the same way round on both phones, then what was finished today. */
export function TodosScreen({ me }: { me: Person }) {
  const todos = useHub((d) => d.todos)
  const now = useNow()
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const doneTitle = useId()
  const today = isoDate(now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const left = (list: TodoList) => forList(todos, list, startOfToday).filter(isOpen)
  const toBuy = left('shopping').length
  const done = todos.filter((todo) => doneToday(todo, startOfToday))
  const open = todos.find((t) => t.id === openId)
  return (
    <>
      <ScreenTitle
        summary={todosSummary(toBuy, todos.filter(isOpen).length - toBuy, dueTodayOrLate(todos, today).length)}
        action={
          <Button size="icon" aria-label="Add to a list" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
          </Button>
        }
      >
        To-dos
      </ScreenTitle>
      <CardStack>
        {LISTS.map((list) => (
          <ListCard key={list} list={list} todos={left(list)} today={today} onOpen={setOpenId} />
        ))}
        {done.length > 0 && (
          <section aria-labelledby={doneTitle} className="grid gap-2 pt-1">
            <h2 id={doneTitle} className="px-1 text-label font-semibold text-ink-quiet">
              Done today · {done.length}
            </h2>
            <ul className={cn(cardClass, 'py-1')}>
              {done.map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={today} showList onOpen={() => setOpenId(todo.id)} />
              ))}
            </ul>
          </section>
        )}
      </CardStack>
      <BottomSheet open={adding} onClose={() => setAdding(false)} title="Add">
        {adding && <TodoSheet me={me} onClose={() => setAdding(false)} />}
      </BottomSheet>
      <BottomSheet open={!!open} onClose={() => setOpenId(null)} title="Details">
        {open && <TodoSheet key={open.id} todo={open} me={me} onClose={() => setOpenId(null)} />}
      </BottomSheet>
    </>
  )
}
