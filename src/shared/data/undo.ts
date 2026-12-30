import type { HubData } from './types'

/**
 * Takes back one change without disturbing anything else.
 *
 * Only the items that change touched go back to how they were. Everything added or edited since,
 * on this phone or the other one, stays. `before` and `after` are the data around the change.
 */
function restoreList<T extends { id: string }>(now: T[], before: T[], after: T[]): T[] {
  if (before === after) return now
  const was = new Map(before.map((item) => [item.id, item]))
  const became = new Map(after.map((item) => [item.id, item]))
  const touched = new Set([
    ...before.filter((item) => became.get(item.id) !== item).map((item) => item.id),
    ...after.filter((item) => was.get(item.id) !== item).map((item) => item.id),
  ])
  if (touched.size === 0) return now
  return [...now.filter((item) => !touched.has(item.id)), ...before.filter((item) => touched.has(item.id))]
}

export function undoChange(now: HubData, before: HubData, after: HubData): HubData {
  return {
    todos: restoreList(now.todos, before.todos, after.todos),
    groups: restoreList(now.groups, before.groups, after.groups),
    money: restoreList(now.money, before.money, after.money),
    plans: restoreList(now.plans, before.plans, after.plans),
    settings: before.settings === after.settings ? now.settings : before.settings,
  }
}
