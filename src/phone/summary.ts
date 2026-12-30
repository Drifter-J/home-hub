/** The line under Home's title: the weekday, then what is left of today. */
export function homeSummary(weekday: string, plansLeft: number, todosDue: number): string {
  const plans = plansLeft === 0 ? 'no plans left' : plansLeft === 1 ? '1 plan left' : `${plansLeft} plans left`
  const todos = todosDue === 0 ? 'nothing due' : todosDue === 1 ? '1 to-do due' : `${todosDue} to-dos due`
  return `${weekday} · ${plans} · ${todos}`
}
