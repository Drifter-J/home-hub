import type { Owner } from '@/shared/people'

/** A plan as the wall draws it. Stored plans use minutes; see CalendarBlock. */
export interface Plan {
  title: string
  owner: Owner
  /** Hours after midnight, so 9.5 is 09:30. */
  start: number
  end: number
}

/** `P` is the caller's own kind of plan, handed back as it was given. */
export interface PlacedPlan<P extends Plan = Plan> {
  plan: P
  /** Fractions of the day column's width. */
  left: number
  width: number
  /** Set when this slot stands for plans that did not fit. */
  more?: number
}

const overlaps = (a: Plan, b: Plan) => a.start < b.end && b.start < a.end

/** Two clashing plans sit side by side. From the third on, they are counted as "+1". */
export function placePlans<P extends Plan>(plans: P[]): PlacedPlan<P>[] {
  const sorted = [...plans].sort((a, b) => a.start - b.start || b.end - a.end)
  const placed: PlacedPlan<P>[] = []
  let group: P[] = []

  const flush = () => {
    const lanes: P[][] = []
    const laned = group.map((plan) => {
      const free = lanes.findIndex((lane) => !lane.some((other) => overlaps(other, plan)))
      const lane = free < 0 ? lanes.length : free
      lanes[lane] = [...(lanes[lane] ?? []), plan]
      return { plan, lane }
    })
    const width = lanes.length <= 1 ? 1 : lanes.length === 2 ? 0.5 : 0.41
    const shown = laned.filter(({ lane }) => lane < 2)
    const hidden = laned.filter(({ lane }) => lane >= 2).map(({ plan }) => plan)
    placed.push(...shown.map(({ plan, lane }) => ({ plan, left: lane * width, width })))

    const [first] = hidden
    if (first) {
      const start = Math.min(...hidden.map((p) => p.start))
      const end = Math.max(...hidden.map((p) => p.end))
      placed.push({ plan: { ...first, start, end }, left: 0.82, width: 0.18, more: hidden.length })
    }
    group = []
  }

  for (const plan of sorted) {
    if (group.length && !group.some((p) => overlaps(p, plan))) flush()
    group.push(plan)
  }
  flush()
  return placed
}

export const clock = (hours: number) => {
  const total = Math.round(hours * 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
