import { Check, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { dueLabel, dueTodayOrLate, forList, isOpen, listName, LISTS } from '@/shared/data/todos'
import { useHub } from '@/shared/data/store'
import type { Todo, TodoList } from '@/shared/data/types'
import type { Person } from '@/shared/people'
import { addDays, isoDate, type IsoDate } from '@/shared/dates'
import { useNow } from '@/shared/useNow'
import { deleteTodo, saveTodo, tickTodo } from '../actions'
import { AvatarLink, Badge, BottomSheet, Card, Empty, Field, ScreenTitle, Segmented } from '../parts'
import { DateField } from '../pickers/DateField'
import { inputClass, listOwner, ownerBg, ownerBorder, ownerText } from '../styles'
import { dueSummary, todosSummary } from '../summary'
import { useSay } from '../route'

const isList = (value: string | undefined): value is TodoList => LISTS.some((list) => list === value)

/** One to-do, on its own list, on Today and on Home. Without `onOpen` it can be ticked but not changed. */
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
      <span className={cn('min-w-0 flex-1 wrap-anywhere', !open && 'text-muted-foreground line-through')}>
        {todo.title}
      </span>
      {showList && <span className={cn('text-label font-semibold', ownerText[owner])}>{listName[todo.list]}</span>}
      {due && <Badge tone={due.late ? 'solid' : 'grey'}>{due.text}</Badge>}
    </>
  )
  const wordsClass = 'flex min-h-13 min-w-0 flex-1 items-center gap-3 py-2 text-left'
  return (
    /* A finished one fades in crossed out, unless Reduce Motion is on. */
    <li
      className={cn(
        'flex items-center gap-0.75 border-b border-border last:border-b-0',
        !open && 'fade-in motion-safe:animate-in',
      )}
    >
      {/* The circle is 26px, in a 44px button pulled left so the circle sits on the card's edge. */}
      <button
        type="button"
        onClick={tick}
        aria-label={open ? `Tick off ${todo.title}` : `Untick ${todo.title}`}
        className="-ml-2.25 grid size-11 shrink-0 place-content-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-60"
      >
        {open ? (
          <span className={cn('size-6.5 rounded-full border-2', ownerBorder[owner])} />
        ) : (
          <span className="grid size-6.5 place-content-center rounded-full bg-input">
            <Check aria-hidden="true" strokeWidth={3} className="size-3.5" />
          </span>
        )}
      </button>
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            wordsClass,
            'rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-60',
          )}
        >
          {words}
        </button>
      ) : (
        <div className={wordsClass}>{words}</div>
      )}
    </li>
  )
}

function TodoDetails({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const say = useSay()
  const [title, setTitle] = useState(todo.title)
  const [due, setDue] = useState(todo.due)
  const [list, setList] = useState(todo.list)
  const save = () => {
    const { due: _old, ...rest } = todo
    saveTodo({ ...rest, title: title.trim() || todo.title, list, ...(due && { due }) }, say)
    onClose()
  }
  return (
    <>
      <Field label="To-do">
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="Due">
        <DateField label="Due" value={due} onChange={setDue} onClear={() => setDue(undefined)} />
      </Field>
      <Segmented
        label="List"
        value={list}
        onChange={setList}
        choices={LISTS.map((value) => ({ value, label: listName[value], owner: listOwner(value) }))}
      />
      <div className="flex gap-3">
        <Button
          variant="secondary"
          className="flex-1"
          onClick={() => {
            deleteTodo(todo.id, say, 'Deleted')
            onClose()
          }}
        >
          Delete
        </Button>
        <Button className="flex-1" onClick={save}>
          Save
        </Button>
      </div>
    </>
  )
}

const QUICK_DATES = ['None', 'Today', 'Tomorrow', 'Weekend'] as const
type QuickDate = (typeof QUICK_DATES)[number]

function quickDate(choice: QuickDate, now: Date): IsoDate | undefined {
  if (choice === 'None') return undefined
  if (choice === 'Today') return isoDate(now)
  if (choice === 'Tomorrow') return isoDate(addDays(now, 1))
  /* The coming Saturday, or today if it already is the weekend. */
  const untilSaturday = (6 - now.getDay() + 7) % 7
  return isoDate(addDays(now, now.getDay() === 0 ? 0 : untilSaturday))
}

/** Like Reminders: type, press return, and keep typing the next one. */
function AddTodo({ list, now }: { list: TodoList; now: Date }) {
  const say = useSay()
  const [title, setTitle] = useState('')
  const [when, setWhen] = useState<QuickDate>('None')
  const name = list === 'shopping' ? 'Add an item' : 'New to-do'
  const add = () => {
    const text = title.trim()
    if (!text) return
    const due = quickDate(when, now)
    saveTodo({ list, title: text, ...(due && { due }) }, say)
    setTitle('')
  }
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        add()
      }}
    >
      <div className="flex gap-2">
        {/* On the page, not in a card, so the field takes the card's colour to stand out. */}
        <input
          className={cn(inputClass, 'min-w-0 flex-1 bg-card')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={name}
          aria-label={name}
          enterKeyHint="done"
        />
        <Button type="submit" aria-label="Add" disabled={!title.trim()} className="w-13 px-0">
          <Plus aria-hidden="true" strokeWidth={2.6} />
        </Button>
      </div>
      {list !== 'shopping' && (
        <div role="group" aria-label="When it is due" className="flex gap-2">
          {QUICK_DATES.map((choice) => (
            <Button
              key={choice}
              variant="tertiary"
              aria-pressed={when === choice}
              onClick={() => setWhen(choice)}
              className={cn('flex-1 px-0', when === choice && 'bg-primary font-bold text-primary-foreground')}
            >
              {choice === 'None' ? 'No date' : choice}
            </Button>
          ))}
        </div>
      )}
    </form>
  )
}

type View = TodoList | 'today'
const VIEWS: View[] = ['today', ...LISTS]
const viewName = (view: View) => (view === 'today' ? 'Today' : listName[view])
const EMPTY: Record<'today' | 'shopping' | 'list', string> = {
  today: 'Nothing due today.',
  shopping: 'Nothing to buy.',
  list: 'Nothing to do.',
}

/**
 * Each list and how much is left on it. Five don't fit on one line at 390px, so the count goes under
 * the name, as the two ends of a time do. They are links, so the phone's back button goes to the last list.
 */
function ListSwitcher({ view, counts }: { view: View; counts: Record<View, number> }) {
  return (
    <nav aria-label="Lists" className="grid grid-cols-5 gap-1 rounded-xl border border-border bg-card p-1">
      {VIEWS.map((item) => {
        const chosen = item === view
        return (
          <a
            key={item}
            href={`#/todos/${item}`}
            aria-current={chosen ? 'page' : undefined}
            className={cn(
              'grid h-13 min-w-0 place-content-center justify-items-center rounded-lg text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-60',
              chosen && 'text-primary-foreground',
              /* A person's list takes their colour. Today belongs to nobody, so it is off-white. */
              chosen && (item === 'today' ? 'bg-primary' : ownerBg[listOwner(item)]),
            )}
          >
            <span className={cn('text-badge font-semibold', chosen && 'font-bold')}>{viewName(item)}</span>{' '}
            <span className="text-base font-semibold tabular-nums">{counts[item]}</span>
          </a>
        )
      })}
    </nav>
  )
}

function ListPage({ view, todos, now }: { view: View; todos: Todo[]; now: Date }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const doneTitle = useId()
  const today = isoDate(now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const shown = view === 'today' ? dueTodayOrLate(todos, today) : forList(todos, view, startOfToday)
  const left = shown.filter(isOpen)
  /* What was finished today. Tomorrow it drops off the list. */
  const done = shown.filter((todo) => !isOpen(todo))
  const open = todos.find((t) => t.id === openId)
  const row = (todo: Todo) => (
    <TodoRow key={todo.id} todo={todo} today={today} showList={view === 'today'} onOpen={() => setOpenId(todo.id)} />
  )
  return (
    <>
      {view !== 'today' && <AddTodo list={view} now={now} />}
      {shown.length === 0 && <Empty>{EMPTY[view === 'today' || view === 'shopping' ? view : 'list']}</Empty>}
      {left.length > 0 && (
        <Card aria-label={view === 'today' ? 'Due today' : view === 'shopping' ? 'To buy' : 'To do'} className="py-1">
          <ul>{left.map(row)}</ul>
        </Card>
      )}
      {done.length > 0 && (
        <div className="grid gap-1.5">
          <h2 id={doneTitle} className="px-1 pt-1 text-label font-semibold text-muted-foreground">
            Done today · {done.length}
          </h2>
          <Card aria-labelledby={doneTitle} className="py-1">
            <ul>{done.map(row)}</ul>
          </Card>
        </div>
      )}
      <BottomSheet open={!!open} onClose={() => setOpenId(null)} title="Details">
        {open && <TodoDetails key={open.id} todo={open} onClose={() => setOpenId(null)} />}
      </BottomSheet>
    </>
  )
}

/** One list at a time, starting on your own. `sub` is the list in the address. */
export function TodosScreen({ sub, me }: { sub?: string; me: Person }) {
  const todos = useHub((d) => d.todos)
  const now = useNow()
  const view: View = sub === 'today' || isList(sub) ? sub : me
  const today = isoDate(now)
  const left = todos.filter(isOpen)
  const due = dueTodayOrLate(todos, today)
  const onList = (all: Todo[], list: TodoList) => all.filter((todo) => todo.list === list).length
  const counts: Record<View, number> = {
    today: due.length,
    meldee: onList(left, 'meldee'),
    jaye: onList(left, 'jaye'),
    both: onList(left, 'both'),
    shopping: onList(left, 'shopping'),
  }
  return (
    <>
      <ScreenTitle
        summary={
          view === 'today' ? dueSummary(due.length) : todosSummary(counts[view], onList(due, view), view === 'shopping')
        }
        action={<AvatarLink me={me} />}
      >
        To-dos
      </ScreenTitle>
      <div className="flex flex-col gap-3.5">
        <ListSwitcher view={view} counts={counts} />
        <ListPage key={view} view={view} todos={todos} now={now} />
      </div>
    </>
  )
}
