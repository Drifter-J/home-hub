/** "no plans", "1 plan", "3 plans". */
export const planCount = (plans: number) => (plans === 0 ? 'no plans' : plans === 1 ? '1 plan' : `${plans} plans`)

/** The line under Home's title: the weekday, then what is left of today. */
export function homeSummary(weekday: string, plansLeft: number, todosDue: number): string {
  const todos = todosDue === 0 ? 'nothing due' : todosDue === 1 ? '1 to-do due' : `${todosDue} to-dos due`
  return `${weekday} · ${planCount(plansLeft)} left · ${todos}`
}

/** The line under the Calendar's title: the chosen day in words, then how many plans it has. */
export const calendarSummary = (day: string, plans: number) => `${day} · ${planCount(plans)}`

/** The line under To-dos' title: what is left to buy and to do, then how much of it is due today or late. */
export function todosSummary(toBuy: number, toDo: number, due: number): string {
  const parts = [toBuy > 0 && `${toBuy} to buy`, toDo > 0 && `${toDo} to do`, due > 0 && `${due} due today`].filter(
    Boolean,
  )
  return parts.length === 0 ? 'Nothing to do or buy' : parts.join(' · ')
}
