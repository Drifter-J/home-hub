import { useMemo } from 'react'
import { useHub } from './store'
import { shownTodos, type ShownTodo } from './todos'

/** Every to-do as it is shown, with what the calendar says about the ones that are in it. */
export function useTodos(): ShownTodo[] {
  const todos = useHub((d) => d.todos)
  const plans = useHub((d) => d.plans)
  /* The same list until something changes: the wall ticks every second, and its to-dos are in `memo`. */
  return useMemo(() => shownTodos(todos, plans), [todos, plans])
}
