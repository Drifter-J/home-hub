import type { Owner } from '@/shared/people'
import type { Plan } from './lanes'

/** Made-up plans for the wall test, by days from today. Real ones come from Google Calendar in step 4. */
const p = (title: string, owner: Owner, start: number, end: number): Plan => ({ title, owner, start, end })

export const samplePlans: Plan[][] = [
  [
    p('Gym', 'jaye', 7.5, 8.25),
    p('Team call', 'meldee', 9, 9.75),
    p('Dentist', 'jaye', 10, 11),
    p('Design review', 'meldee', 11, 12),
    p('Lunch together', 'both', 12.5, 13.5),
    p('Boiler visit', 'jaye', 14, 15),
    p('Client call', 'meldee', 15.5, 16.5),
    p('Pilates', 'meldee', 18, 19),
    p('Climbing', 'jaye', 18.5, 19.5),
    p('Dinner with friends', 'both', 20, 22),
  ],
  [
    p('Haircut', 'meldee', 9.5, 10.5),
    p('Bank visit', 'jaye', 13, 14),
    p('Physio', 'jaye', 17, 18),
    p('Cinema', 'both', 19, 21.5),
  ],
  [
    p('Food shop', 'both', 10, 11),
    p('Museum', 'both', 12, 15),
    p('Call home', 'meldee', 16, 17),
    p('Football', 'jaye', 16.5, 18),
    p('Birthday party', 'both', 19, 22),
  ],
  [p('Brunch', 'both', 11, 12.5), p('Yoga', 'meldee', 17, 18)],
  [p('Climbing', 'jaye', 19, 20.5)],
  [
    p('Team call', 'meldee', 9, 10),
    p('Pilates', 'meldee', 18, 19),
    p('Book club', 'jaye', 20, 21),
    p('Call Mum', 'meldee', 21.5, 22),
  ],
  [p('GP visit', 'meldee', 8.75, 9.5)],
]

export interface SampleTodo {
  title: string
  due?: string
  late?: boolean
  done?: boolean
}

export const sampleTodos: Record<Owner, SampleTodo[]> = {
  meldee: [
    { title: 'Pick up laundry', due: 'Today' },
    { title: 'Water the plants', due: 'Fri' },
    { title: 'Book train tickets', due: 'Sat' },
    { title: 'Post parcel', done: true },
  ],
  jaye: [
    { title: 'Return library books', due: '2 days late', late: true },
    { title: 'Clean the bathroom', due: 'Today' },
    { title: 'Wash bedding', due: 'Sat' },
    { title: 'Pay council tax', due: 'Mon' },
  ],
  both: [
    { title: 'Shopping', due: '5 items' },
    { title: 'Fix shelf', due: 'Sun' },
  ],
}

export const sampleWeather = [
  { when: 'Now', icon: '🌧️', degrees: 6 },
  { when: '1pm', icon: '☁️', degrees: 9 },
  { when: '5pm', icon: '🌤️', degrees: 8 },
  { when: '9pm', icon: '🌙', degrees: 4 },
]

export const sampleTrains = [
  {
    station: 'East Acton · Central',
    status: 'Minor delays',
    delayed: true,
    next: [
      [2, 'Epping'],
      [6, 'Hainault'],
      [14, 'Epping'],
    ],
  },
  {
    station: 'Acton Central · Mildmay',
    status: 'Good service',
    delayed: false,
    next: [
      [4, 'Stratford'],
      [17, 'Stratford'],
      [30, 'Stratford'],
    ],
  },
] as const
