import { Check, Clock, Plus } from 'lucide-react'
import { useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  doneToday,
  dueLabel,
  dueTodayOrLate,
  eventFor,
  forList,
  isOpen,
  listName,
  LISTS,
  type ShownTodo,
} from '@/shared/data/todos'
import { useTodos } from '@/shared/data/useTodos'
import type { Plan, TodoList } from '@/shared/data/types'
import { Field, TextField } from '@/shared/Field'
import type { Person } from '@/shared/people'
import { clockFromMinutes, isoDate, type IsoDate } from '@/shared/dates'
import { useNow } from '@/shared/useNow'
import { deleteTodo, moveToShopping, reorderTodo, saveTodo, tickTodo } from '../actions'
import { DragHandle } from '../DragHandle'
import { Badge, BottomSheet, ButtonRow, CardStack, Empty, ScreenTitle, Segmented, SwipeRow, SwitchRow } from '../parts'
import { DateField } from '../pickers/DateField'
import { endsAfterStart, planTimes, whenOf } from '../pickers/times'
import { WhenField } from '../pickers/WhenField'
import { cardClass, inputClass, listOwner, ownerBorder, ownerText, wellClass } from '../styles'
import { todosSummary } from '../summary'
import { useSay } from '../route'
import { LockedPlan } from './PlanSheet'

/** One to-do, on its own list, under Done today and on Home. Without `onOpen` it can be ticked but not changed or deleted. */
export function TodoRow({
  todo,
  today,
  showList,
  onOpen,
  handle,
}: {
  todo: ShownTodo
  today: IsoDate
  showList?: boolean
  onOpen?: () => void
  /** The grip that moves it, when it is on a list that can be put in another order. */
  handle?: ReactNode
}) {
  const say = useSay()
  const owner = listOwner(todo.list)
  const open = isOpen(todo)
  const due = todo.due && open ? dueLabel(todo.due, today) : null
  const start = todo.event?.start
  const tick = () => {
    tickTodo(todo.id, open, say, open ? 'Done' : undefined)
  }
  const words = (
    <>
      <span className={cn('min-w-0 flex-1 wrap-anywhere', !open && 'text-ink-quiet line-through')}>{todo.title}</span>
      {showList && <span className={cn('text-label font-semibold', ownerText[owner])}>{listName[todo.list]}</span>}
      {due && (
        <Badge tone={due.late ? owner : 'grey'}>
          {/* The clock tells a late one from the rest without its colour. */}
          <span className="flex items-center gap-1">
            {due.late && <Clock aria-hidden="true" strokeWidth={3} className="size-3" />}
            {due.text}
            {!due.late && start !== undefined && `, ${clockFromMinutes(start)}`}
          </span>
        </Badge>
      )}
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
      {handle}
    </div>
  )
  return (
    /* A finished one fades in crossed out, unless Reduce Motion is on. One held by its grip is lifted out of the card,
       from edge to edge, and the others slide out of its way: `dragRow` marks them. */
    <li
      className={cn(
        'border-b border-edge last:border-b-0 data-[drag=held]:relative data-[drag=held]:z-10 data-[drag=held]:-mx-4 data-[drag=held]:rounded-3xl data-[drag=held]:bg-fill data-[drag=held]:px-4 data-[drag=aside]:motion-safe:transition-transform',
        !open && 'fade-in motion-safe:animate-in',
      )}
    >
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

/** A to-do whose event only Google can change. It can still be deleted here, which leaves the event. */
function LockedTodo({ todo, event, onClose }: { todo: ShownTodo; event: Plan; onClose: () => void }) {
  const say = useSay()
  return (
    <>
      <p className="font-semibold wrap-anywhere">{todo.title}</p>
      <LockedPlan plan={event} />
      <Button
        variant="secondary"
        onClick={() => {
          deleteTodo(todo.id, say, 'Deleted')
          onClose()
        }}
      >
        Delete
      </Button>
    </>
  )
}

/**
 * The one form that adds and changes. Without `todo` it adds. The list comes first, because the rest follows it:
 * the Groceries list holds items, which have no date. A new to-do can be put in the calendar too. One that is there
 * has a time as well as a day, and needs the day.
 */
function TodoForm({
  todo,
  startOn,
  titleField,
  onClose,
}: {
  todo?: ShownTodo
  /** The list that is chosen to begin with. */
  startOn: TodoList
  titleField?: RefObject<HTMLInputElement | null>
  onClose: () => void
}) {
  const say = useSay()
  const today = isoDate(useNow())
  const [title, setTitle] = useState(todo?.title ?? '')
  const [due, setDue] = useState(todo?.due)
  const [list, setList] = useState(startOn)
  const [entering, setEntering] = useState(false)
  const [when, setWhen] = useState(() => whenOf(todo?.event))
  const dueId = useId()
  const shopping = list === 'shopping'
  const inCalendar = todo ? todo.event !== undefined : entering
  const day = due ?? (inCalendar ? today : undefined)
  /* A to-do always keeps a name: one that is being changed falls back to the name it had. */
  const name = title.trim() || todo?.title
  const ready = !!name && (shopping || !inCalendar || endsAfterStart(when))
  const save = () => {
    if (!ready) return
    const { due: _old, event, ...rest }: Partial<ShownTodo> = todo ?? {}
    if (shopping) {
      if (todo && event) moveToShopping(todo.id, name, say)
      else saveTodo({ ...rest, list, title: name }, say)
    } else {
      const saved = { ...rest, list, title: name, ...(day && { due: day }) }
      saveTodo(
        saved,
        say,
        inCalendar && day ? eventFor({ list, title: name, due: day }, planTimes(when), todo) : undefined,
      )
    }
    /* Groceries are added several at a time, so the sheet stays open for the next one. */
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
      <TextField
        ref={titleField}
        label={shopping ? 'Item' : 'To-do'}
        className={inputClass}
        value={title}
        onChange={setTitle}
        enterKeyHint="done"
      />
      {!shopping && (
        <Field label="Due" id={dueId}>
          <DateField
            id={dueId}
            label="Due"
            value={day}
            onChange={setDue}
            onClear={inCalendar ? undefined : () => setDue(undefined)}
          />
        </Field>
      )}
      {!shopping && !todo && (
        <div className={wellClass}>
          <SwitchRow label="Enter into calendar?" checked={entering} onChange={setEntering} />
        </div>
      )}
      {!shopping && inCalendar && <WhenField value={when} onChange={setWhen} />}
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
          <Button type="submit" disabled={!ready}>
            Save
          </Button>
        </ButtonRow>
      ) : (
        <Button type="submit" disabled={!ready}>
          {shopping ? 'Add item' : 'Add to-do'}
        </Button>
      )}
    </form>
  )
}

/**
 * One list: its name in its colour, how much is left on it, a button that adds to it, and what is on it. Two or more
 * can be put in order.
 */
function ListCard({
  list,
  todos,
  today,
  onAdd,
  onOpen,
}: {
  list: TodoList
  todos: ShownTodo[]
  today: IsoDate
  onAdd: () => void
  onOpen: (id: string) => void
}) {
  const say = useSay()
  return (
    <section aria-label={listName[list]} className="grid gap-1">
      <div className="flex items-center justify-between gap-3 pl-1">
        <h2 className="text-label font-semibold text-ink-quiet">
          <span className={cn('font-bold', ownerText[listOwner(list)])}>{listName[list]}</span> · {todos.length}
        </h2>
        <Button variant="quiet" aria-label={`Add to ${listName[list]}`} onClick={onAdd}>
          Add
        </Button>
      </div>
      {todos.length === 0 ? (
        <Empty>{list === 'shopping' ? 'Nothing to buy' : 'Nothing to do'}</Empty>
      ) : (
        <ul className={cn(cardClass, 'py-1')}>
          {todos.map((todo, place) => (
            <TodoRow
              key={todo.id}
              todo={todo}
              today={today}
              onOpen={() => onOpen(todo.id)}
              handle={
                todos.length > 1 && (
                  <DragHandle
                    name={todo.title}
                    place={place}
                    count={todos.length}
                    onMove={(to) => reorderTodo(todo.id, to, say)}
                  />
                )
              }
            />
          ))}
        </ul>
      )}
    </section>
  )
}

/** Every list on one page, the same way round on both phones, then what was finished today. */
export function TodosScreen({ me }: { me: Person }) {
  const todos = useTodos()
  const now = useNow()
  /* The list being added to. `typing` says whether its field is ready for typing as soon as the sheet opens. */
  const [adding, setAdding] = useState<{ list: TodoList; typing: boolean } | null>(null)
  const titleField = useRef<HTMLInputElement>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const doneTitle = useId()
  const today = isoDate(now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const left = (list: TodoList) => forList(todos, list, startOfToday).filter(isOpen)
  const toBuy = left('shopping').length
  const done = todos.filter((todo) => doneToday(todo, startOfToday))
  const open = todos.find((t) => t.id === openId)
  const typeOnto = (list: TodoList) => {
    /* An iPhone only brings its keyboard up for a field that is focused during the tap itself, so the sheet is drawn
       straight away. */
    flushSync(() => setAdding({ list, typing: true }))
    titleField.current?.focus()
  }
  return (
    <>
      <ScreenTitle
        summary={todosSummary(toBuy, todos.filter(isOpen).length - toBuy, dueTodayOrLate(todos, today).length)}
        action={
          <Button size="icon" aria-label="Add to a list" onClick={() => setAdding({ list: me, typing: false })}>
            <Plus aria-hidden="true" />
          </Button>
        }
      >
        To-dos
      </ScreenTitle>
      <CardStack>
        {LISTS.map((list) => (
          <ListCard
            key={list}
            list={list}
            todos={left(list)}
            today={today}
            onAdd={() => typeOnto(list)}
            onOpen={setOpenId}
          />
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
      <BottomSheet
        open={!!adding}
        onClose={() => setAdding(null)}
        title="Add"
        initialFocus={adding?.typing ? titleField : undefined}
      >
        {adding && <TodoForm startOn={adding.list} titleField={titleField} onClose={() => setAdding(null)} />}
      </BottomSheet>
      <BottomSheet open={!!open} onClose={() => setOpenId(null)} title="Details">
        {open?.event?.google === 'locked' ? (
          <LockedTodo todo={open} event={open.event} onClose={() => setOpenId(null)} />
        ) : (
          open && <TodoForm key={open.id} todo={open} startOn={open.list} onClose={() => setOpenId(null)} />
        )}
      </BottomSheet>
    </>
  )
}
