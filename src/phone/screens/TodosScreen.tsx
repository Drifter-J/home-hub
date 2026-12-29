import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { dueLabel, dueTodayOrLate, forList, isOpen, listName, LISTS } from '@/shared/data/todos'
import { useHub } from '@/shared/data/store'
import type { Todo, TodoList } from '@/shared/data/types'
import { addDays, isoDate, type IsoDate } from '@/shared/dates'
import { useNow } from '@/shared/useNow'
import { deleteTodo, saveTodo, tickTodo } from '../actions'
import { BottomSheet, Empty, Field, ScreenTitle, Segmented } from '../parts'
import { inputClass, listOwner, ownerBg, ownerBorder, ownerText } from '../styles'
import { useSay } from '../route'

const isList = (value: string | undefined): value is TodoList => LISTS.some((list) => list === value)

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
    const undo = tickTodo(todo.id, open, say)
    if (open) say('Done', undo)
  }
  return (
    <li className="flex items-center gap-1 border-b border-border">
      <button
        type="button"
        onClick={tick}
        aria-label={open ? `Tick off ${todo.title}` : `Untick ${todo.title}`}
        className="grid size-11 shrink-0 place-content-center active:opacity-60"
      >
        <span className={cn('size-6 rounded-full border-2', ownerBorder[owner], !open && ownerBg[owner])} />
      </button>
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        className="min-h-12 flex-1 py-1.5 text-left active:opacity-60"
      >
        <span className={cn(!open && 'text-muted-foreground line-through')}>{todo.title}</span>
        {(due || showList) && (
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            {due && (
              <span
                className={cn(due.late && 'rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground')}
              >
                {due.text}
              </span>
            )}
            {showList && <span className={ownerText[owner]}>{listName[todo.list]}</span>}
          </span>
        )}
      </button>
    </li>
  )
}

function TodoDetails({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const say = useSay()
  const [title, setTitle] = useState(todo.title)
  const [due, setDue] = useState(todo.due ?? '')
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
        <input className={inputClass} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
      <Segmented
        label="List"
        value={list}
        onChange={setList}
        choices={LISTS.map((value) => ({ value, label: listName[value], owner: listOwner(value) }))}
      />
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="touch"
          className="flex-1"
          onClick={() => {
            say('Deleted', deleteTodo(todo.id, say))
            onClose()
          }}
        >
          Delete
        </Button>
        <Button size="touch" className="flex-1" onClick={save}>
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
  const owner = listOwner(list)
  const add = () => {
    const text = title.trim()
    if (!text) return
    const due = quickDate(when, now)
    saveTodo({ list, title: text, ...(due && { due }) }, say)
    setTitle('')
  }
  return (
    <form
      className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] grid gap-2 bg-background pt-3 pb-2"
      onSubmit={(e) => {
        e.preventDefault()
        add()
      }}
    >
      <div className="flex gap-2">
        <input
          className={inputClass}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={list === 'shopping' ? 'Add an item' : 'New to-do'}
          aria-label={list === 'shopping' ? 'Add an item' : 'New to-do'}
          enterKeyHint="done"
        />
        <Button type="submit" size="touch" disabled={!title.trim()} className={cn(ownerBg[owner])}>
          Add
        </Button>
      </div>
      {list !== 'shopping' && (
        <div className="flex gap-1.5">
          {QUICK_DATES.map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={when === choice}
              onClick={() => setWhen(choice)}
              className={cn(
                'min-h-11 flex-1 rounded-xl border border-input text-sm text-muted-foreground',
                when === choice && 'border-primary font-semibold text-foreground',
              )}
            >
              {choice === 'None' ? 'No date' : choice}
            </button>
          ))}
        </div>
      )}
    </form>
  )
}

function ListPage({ list, todos, now }: { list: TodoList | 'today'; todos: Todo[]; now: Date }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const today = isoDate(now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const shown =
    list === 'today'
      ? dueTodayOrLate(todos, today).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
      : forList(todos, list, startOfToday)
  const open = todos.find((t) => t.id === openId)
  return (
    <>
      <a href="#/todos" className="-ml-2 flex min-h-11 items-center px-2 text-muted-foreground">
        ‹ Lists
      </a>
      <h1 className={cn('pb-2 text-3xl font-bold tracking-tight', list !== 'today' && ownerText[listOwner(list)])}>
        {list === 'today' ? 'Today' : listName[list]}
      </h1>
      {shown.length === 0 && (
        <Empty>
          {list === 'today' ? 'Nothing due today.' : list === 'shopping' ? 'Nothing to buy.' : 'Nothing to do.'}
        </Empty>
      )}
      <ul>
        {shown.map((todo) => (
          <TodoRow
            key={todo.id}
            todo={todo}
            today={today}
            showList={list === 'today'}
            onOpen={() => setOpenId(todo.id)}
          />
        ))}
      </ul>
      {list !== 'today' && <AddTodo list={list} now={now} />}
      <BottomSheet open={!!open} onClose={() => setOpenId(null)} title="Details">
        {open && <TodoDetails key={open.id} todo={open} onClose={() => setOpenId(null)} />}
      </BottomSheet>
    </>
  )
}

export function TodosScreen({ sub }: { sub?: string }) {
  const todos = useHub((d) => d.todos)
  const now = useNow()
  if (sub === 'today' || isList(sub)) return <ListPage key={sub} list={sub} todos={todos} now={now} />

  const open = todos.filter(isOpen)
  const tiles = [
    { href: '#/todos/today', label: 'Today', count: dueTodayOrLate(todos, isoDate(now)).length },
    { href: '#/todos/shopping', label: 'Shopping', count: open.filter((t) => t.list === 'shopping').length },
  ]
  return (
    <>
      <ScreenTitle>To-dos</ScreenTitle>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((tile) => (
          <a
            key={tile.label}
            href={tile.href}
            className="rounded-2xl bg-card p-3 text-sm font-medium text-muted-foreground active:opacity-70"
          >
            <b className="block text-2xl text-foreground">{tile.count}</b>
            {tile.label}
          </a>
        ))}
      </div>
      <h2 className="pt-5 pb-1 text-sm text-muted-foreground">Lists</h2>
      <ul>
        {LISTS.map((list) => (
          <li key={list} className="border-b border-border">
            <a href={`#/todos/${list}`} className="flex min-h-13 items-center gap-3 active:opacity-70">
              <span className={cn('size-6 rounded-full', ownerBg[listOwner(list)])} />
              <span className="flex-1">{listName[list]}</span>
              <span className="text-muted-foreground">{open.filter((t) => t.list === list).length} ›</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
