/** "no plans", "1 plan", "3 plans". */
export const planCount = (plans: number) => (plans === 0 ? 'no plans' : plans === 1 ? '1 plan' : `${plans} plans`)

/** The line under Home's title: the weekday, then what is left of today. */
export function homeSummary(weekday: string, plansLeft: number, todosDue: number): string {
  const todos = todosDue === 0 ? 'nothing due' : todosDue === 1 ? '1 to-do due' : `${todosDue} to-dos due`
  return `${weekday} · ${planCount(plansLeft)} left · ${todos}`
}

/** The line under the Calendar's title: the chosen day in words, then how many plans it has. */
export const calendarSummary = (day: string, plans: number) => `${day} · ${planCount(plans)}`

/** The line under To-dos' title for one list: what is still open, then how much of it is due today or late. */
export function todosSummary(open: number, due: number, shopping: boolean): string {
  const verb = shopping ? 'buy' : 'do'
  if (open === 0) return `Nothing to ${verb}`
  return due === 0 ? `${open} to ${verb}` : `${open} to ${verb} · ${due} due today`
}

/** The same line for Today, which holds only what is due. */
export const dueSummary = (due: number) => (due === 0 ? 'Nothing due today' : `${due} due today`)
