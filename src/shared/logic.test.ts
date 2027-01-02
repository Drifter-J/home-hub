import { describe, expect, it } from 'vitest'
import { balanceFor, balancesFor, byMonth, formatPence, parseAmount, parseShare, splitEqually } from './data/money'
import { EMPTY, parseHub } from './data/parse'
import { dueLabel, dueTodayOrLate, forList, moveTodo } from './data/todos'
import type { MoneyEntry, Todo } from './data/types'
import { isHomeAddress } from './homeAddress'
import { clockFromMinutes, daysBetween, isIsoDate, isoDate } from './dates'
import { parseArrivals, parseStatus, STATIONS } from './live/trains'
import { retryDelay, untilDue } from './live/useLive'
import { advise, parseWeather, pickSlots, sky, type Hour } from './live/weather'

const expense = (pence: number, paidBy: 'mel' | 'jay', shares = splitEqually(pence, paidBy)): MoneyEntry => ({
  kind: 'expense',
  currency: 'GBP',
  id: `${pence}`,
  date: '2027-01-14',
  title: 'x',
  pence,
  paidBy,
  shares,
  createdAt: 1,
})

describe('money', () => {
  it('works out who owes whom', () => {
    const entries: MoneyEntry[] = [
      expense(3840, 'jay'),
      expense(5200, 'mel'),
      expense(6200, 'jay', { mel: 4200, jay: 2000 }),
    ]
    expect(balanceFor(entries, 'jay')).toBe(1920 - 2600 + 4200)
    expect(balanceFor(entries, 'mel')).toBe(-balanceFor(entries, 'jay'))
  })

  it.each([
    ['38.40', 3840],
    ['38.4', 3840],
    ['38', 3800],
    ['£1,250.05', 125005],
    [' 0.01 ', 1],
    ['1,234,567.8', 123456780],
    ['38,40', 3840],
    ['€1.250', null],
    ['1,2,3', null],
  ])('reads %s', (text, pence) => expect(parseAmount(text)).toBe(pence))
  it.each(['', '0', '0.00', '-5', '3.999', 'abc', '1e3', '12.', '.5'])('refuses %j', (text) =>
    expect(parseAmount(text)).toBeNull(),
  )
  it('never drifts the way decimals do', () => expect((parseAmount('0.10') ?? 0) + (parseAmount('0.20') ?? 0)).toBe(30))
  it('writes amounts', () => {
    expect(formatPence(3840)).toBe('£38.40')
    expect(formatPence(5)).toBe('£0.05')
    expect(formatPence(-125005)).toBe('£1,250.05')
    expect(formatPence(-125005, 'EUR')).toBe('€1,250.05')
    expect(formatPence(48000, 'JPY')).toBe('¥48,000')
  })
  it('reads yen and won as whole numbers only', () => {
    expect(parseAmount('¥48,000', 'JPY')).toBe(48000)
    expect(parseAmount('2500000', 'KRW')).toBe(2_500_000)
    for (const text of ['0', '38.40', '38,40', '1234567890']) expect(parseAmount(text, 'JPY')).toBeNull()
    expect(parseShare('0', 'JPY')).toBe(0)
  })
  it('never adds two currencies together, and leaves out what is settled', () => {
    const yen = { currency: 'JPY' } as const
    const entries: MoneyEntry[] = [
      { ...expense(48000, 'mel'), ...yen },
      expense(3840, 'jay'),
      { ...expense(1000, 'jay'), currency: 'EUR' },
      { ...expense(1000, 'mel'), currency: 'EUR' },
    ]
    expect(balancesFor(entries, 'jay')).toEqual([
      ['GBP', 1920],
      ['JPY', -24000],
    ])
  })
})

describe('money by month', () => {
  const paid = (id: string, date: string, createdAt: number): MoneyEntry => ({
    kind: 'payment',
    currency: 'GBP',
    id,
    date,
    createdAt,
    from: 'jay',
    pence: 100,
  })
  it('puts the newest month, day and entry first, and leaves the list it was given alone', () => {
    const entries = [paid('a', '2026-11-30', 1), paid('b', '2026-12-01', 2), paid('c', '2026-12-01', 3)]
    const months = byMonth(entries).map(([month, list]) => [month, list.map((e) => e.id)])
    expect(months).toEqual([
      ['2026-12', ['c', 'b']],
      ['2026-11', ['a']],
    ])
    expect(entries.map((e) => e.id)).toEqual(['a', 'b', 'c'])
  })
  it('has no months when there is no money', () => expect(byMonth([])).toEqual([]))
})

describe('dates', () => {
  it('counts days across a clock change', () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(daysBetween('2027-10-30', '2027-11-01')).toBe(2)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
  })
  it('knows a real date from a made-up one', () => {
    expect(isIsoDate('2027-02-06')).toBe(true)
    expect(isIsoDate('2027-2-6')).toBe(false)
    expect(isIsoDate(20270206)).toBe(false)
  })
  it('keeps the local day late at night', () => expect(isoDate(new Date(2027, 0, 14, 23, 59))).toBe('2027-01-14'))
  it('writes times', () => expect(clockFromMinutes(570)).toBe('09:30'))
})

describe('to-dos', () => {
  const today = '2027-01-14'
  it.each([
    ['2027-01-12', '2 days late', true],
    ['2027-01-13', '1 day late', true],
    ['2027-01-14', 'Today', false],
    ['2027-01-15', 'Tomorrow', false],
    ['2027-01-16', 'Sat 16 Jan', false],
    ['2027-02-06', 'Sat 6 Feb', false],
  ])('%s reads as %s', (due, text, late) => expect(dueLabel(due, today)).toEqual({ text, late }))

  const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({
    id,
    list: 'jay',
    title: id,
    createdAt: 1,
    ...extra,
  })
  const start = new Date(2027, 0, 14).getTime()
  const todos = [
    todo('newest', { due: '2027-01-12', createdAt: 9 }),
    todo('second of two added at once', { createdAt: 5 }),
    todo('first of two added at once', { createdAt: 5 }),
    todo('oldest', { due: '2027-01-20' }),
    todo('done today', { doneAt: start + 5 }),
    todo('done yesterday', { doneAt: start - 5 }),
    todo('hers', { list: 'mel', due: today }),
  ]
  it('lists the oldest first, and drops what was finished before today', () =>
    expect(forList(todos, 'jay', start).map((t) => t.id)).toEqual([
      'oldest',
      'first of two added at once',
      'second of two added at once',
      'newest',
      'done today',
    ]))
  it('finds what is due', () => expect(dueTodayOrLate(todos, today).map((t) => t.id)).toEqual(['newest', 'hers']))
})

describe('moving a to-do', () => {
  const at = (id: string, createdAt: number): Todo => ({ id, list: 'jay', title: id, createdAt })
  const times = (todos: Todo[]) => Object.fromEntries(todos.map((todo) => [todo.id, todo.createdAt]))

  it('puts it halfway between its new neighbours, and sends nothing else', () => {
    const todos = [at('a', 1000), at('b', 2000), at('c', 3000)]
    const after = moveTodo(todos, 'c', 1, 9000)
    expect(times(after)).toEqual({ a: 1000, b: 2000, c: 1500 })
    expect(after.filter((todo) => !todos.includes(todo)).map((todo) => todo.id)).toEqual(['c'])
  })
  it('makes room when there is no time free between them', () =>
    expect(times(moveTodo([at('a', 10), at('b', 11), at('c', 12), at('d', 500)], 'd', 1, 9000))).toEqual({
      a: 10,
      d: 11,
      b: 12,
      c: 13,
    }))
  it('stays below now at the bottom, so what is added next still goes under it', () => {
    const moved = times(moveTodo([at('a', 1000), at('b', 2000)], 'a', 1, 9000)).a
    expect(moved).toBeGreaterThan(2000)
    expect(moved).toBeLessThan(9000)
  })
})

describe('saved data', () => {
  it('starts empty from nothing or nonsense', () => {
    expect(parseHub(null)).toEqual(EMPTY)
    expect(parseHub('{oops')).toEqual(EMPTY)
    expect(parseHub('[1,2]')).toEqual(EMPTY)
    expect(parseHub('7')).toEqual(EMPTY)
  })
  it('still reads a copy saved when Mel and Jay were stored under their older names', () => {
    const date = '2027-01-14'
    const base = { date, pence: 100, currency: 'GBP', createdAt: 1 }
    const shares = { meldee: 40, jaye: 60 }
    const old = {
      todos: [{ id: 'a', list: 'meldee', title: 'Bins', createdAt: 1 }],
      plans: [{ id: 'b', owner: 'jaye', title: 'Dentist', date }],
      money: [
        { ...base, kind: 'expense', id: 'c', title: 'Pizza', paidBy: 'jaye', shares, addedBy: 'meldee' },
        { ...base, kind: 'payment', id: 'd', from: 'meldee' },
      ],
    }
    expect(parseHub(JSON.stringify(old))).toMatchObject({
      todos: [{ list: 'mel' }],
      plans: [{ owner: 'jay' }],
      money: [{ paidBy: 'jay', shares: { mel: 40, jay: 60 }, addedBy: 'mel' }, { from: 'mel' }],
    })
  })
  it('keeps good items and drops damaged ones', () => {
    const raw = JSON.stringify({
      todos: [
        { id: 'a', list: 'jay', title: 'ok', createdAt: 1 },
        { id: 'b', list: 'nobody', title: 'bad', createdAt: 1 },
        null,
      ],
      money: [
        {
          kind: 'expense',
          currency: 'GBP',
          id: 'e',
          date: '2027-01-14',
          title: 't',
          pence: 100,
          paidBy: 'jay',
          shares: { mel: 50, jay: 50 },
          createdAt: 1,
        },
        {
          kind: 'expense',
          currency: 'GBP',
          id: 'f',
          date: '2027-01-14',
          title: 't',
          pence: 100,
          paidBy: 'jay',
          shares: { mel: 50, jay: 49 },
          createdAt: 1,
        },
        { kind: 'payment', currency: 'GBP', id: 'p', date: '2027-01-14', pence: 12.5, from: 'jay', createdAt: 1 },
        { kind: 'payment', currency: 'GBP', id: 'q', date: '2027-01-14', pence: 12, from: 'nobody', createdAt: 1 },
        { kind: 'gift', id: 'g', date: '2027-01-14', pence: 12, createdAt: 1 },
      ],
      plans: [
        { id: 'p', owner: 'both', title: 'x', date: '2027-01-14', start: 600, end: 540 },
        { id: 'q', owner: 'both', title: 'x', date: '2027-02-31x' },
      ],
      settings: {
        wallTimes: [
          { from: 60, to: 'noon' },
          { from: 0, to: 60 },
        ],
        wakeMinutes: 0,
      },
    })
    const hub = parseHub(raw)
    expect(hub.todos.map((t) => t.id)).toEqual(['a'])
    expect(hub.money.map((m) => m.id)).toEqual(['e'])
    expect(hub.plans).toEqual([])
    expect(hub.settings).toEqual({ wallTimes: [{ from: 0, to: 60 }], wakeMinutes: 10 })
  })
  it('uses the usual wall times when they are missing', () =>
    expect(parseHub(JSON.stringify({ settings: { wakeMinutes: 5 } })).settings).toEqual({
      ...EMPTY.settings,
      wakeMinutes: 5,
    }))
  it('lets the wall have no on times at all', () =>
    expect(parseHub(JSON.stringify({ settings: { wallTimes: [], wakeMinutes: 5 } })).settings).toEqual({
      wallTimes: [],
      wakeMinutes: 5,
    }))
})

describe('weather', () => {
  const hours = (feels: (h: number) => number, rain: (h: number) => number): Hour[] =>
    Array.from({ length: 48 }, (_, i) => ({
      time: `2027-01-${i < 24 ? 14 : 15}T${String(i % 24).padStart(2, '0')}:00`,
      degrees: feels(i) + 2,
      feelsLike: feels(i),
      rainChance: rain(i),
      code: rain(i) >= 40 ? 61 : 3,
      isDay: i % 24 > 7 && i % 24 < 17,
    }))
  const now = '2027-01-14T10:20'

  it('says coat and umbrella on a cold wet morning', () =>
    expect(
      advise(
        hours(
          () => 3,
          (h) => (h < 11 ? 80 : 5),
        ),
        now,
      ),
    ).toEqual({
      take: ['coat', 'umbrella'],
      headline: 'Coat + umbrella',
      detail: 'Rain until 11:00, feels like 3° now',
    }))
  it('warns of rain later', () =>
    expect(
      advise(
        hours(
          () => 12,
          (h) => (h >= 15 && h < 17 ? 60 : 0),
        ),
        now,
      )?.detail,
    ).toBe('Rain from 15:00, feels like 12° now'))
  it('says T-shirt on a warm dry day', () =>
    expect(
      advise(
        hours(
          () => 22,
          () => 0,
        ),
        now,
      ),
    ).toEqual({ take: ['tshirt'], headline: 'T-shirt', detail: 'Dry, feels like 22° now' }))
  it('dresses for the coldest hour ahead, not just now', () =>
    expect(
      advise(
        hours(
          (h) => (h > 18 ? 4 : 17),
          () => 0,
        ),
        now,
      )?.headline,
    ).toBe('Coat'))
  it('shifts for someone who feels the cold', () => {
    expect(
      advise(
        hours(
          () => 11,
          () => 0,
        ),
        now,
      )?.headline,
    ).toBe('Hoodie')
    expect(
      advise(
        hours(
          () => 11,
          () => 0,
        ),
        now,
        2,
      )?.headline,
    ).toBe('Coat')
  })
  it('picks now and the next three times of day, into tomorrow', () => {
    const h = hours(
      () => 5,
      () => 0,
    )
    expect(pickSlots(h, now).map((s) => s.label)).toEqual(['Now', '13:00', '17:00', '21:00'])
    expect(pickSlots(h, '2027-01-14T18:05').map((s) => s.label)).toEqual(['Now', '21:00', '08:00', '13:00'])
  })
  it('has nothing to say once the forecast has run out', () => {
    expect(
      advise(
        hours(
          () => 5,
          () => 0,
        ),
        '2027-01-17T10:00',
      ),
    ).toBeNull()
    expect(
      pickSlots(
        hours(
          () => 5,
          () => 0,
        ),
        '2027-01-17T10:00',
      ),
    ).toEqual([])
  })
  it('draws night and day differently', () => {
    expect(sky({ code: 0, isDay: true })).toBe('sun')
    expect(sky({ code: 0, isDay: false })).toBe('night')
    expect(sky({ code: 63, isDay: false })).toBe('rain')
  })
  it.each([
    [1, 'sunAndCloud'],
    [45, 'fog'],
    [73, 'snow'],
    [86, 'snow'],
    [95, 'storm'],
  ])('draws weather code %i as %s', (code, drawn) => expect(sky({ code, isDay: true })).toBe(drawn))
  it('reads the real answer shape and refuses a broken one', () => {
    const good = {
      hourly: {
        time: ['2027-01-14T00:00'],
        temperature_2m: [11.7],
        apparent_temperature: [9],
        precipitation_probability: [0],
        weather_code: [3],
        is_day: [0],
      },
    }
    expect(parseWeather(good)).toEqual([
      { time: '2027-01-14T00:00', degrees: 11.7, feelsLike: 9, rainChance: 0, code: 3, isDay: false },
    ])
    expect(parseWeather({ hourly: { ...good.hourly, is_day: [] } })).toBeNull()
    expect(parseWeather({ hourly: { ...good.hourly, is_day: [0, 1] } })).toBeNull()
    expect(parseWeather({ hourly: { ...good.hourly, time: undefined } })).toBeNull()
    expect(parseWeather({ hourly: { ...good.hourly, temperature_2m: [null] } })).toBeNull()
    expect(parseWeather({ hourly: { ...good.hourly, weather_code: ['3'] } })).toBeNull()
    expect(parseWeather({ hourly: 'soon' })).toBeNull()
    expect(parseWeather({ error: true })).toBeNull()
    expect(parseWeather('oops')).toBeNull()
  })
})

describe('trains', () => {
  const [central, mildmay] = STATIONS as [(typeof STATIONS)[number], (typeof STATIONS)[number]]
  const train = (direction: string, timeToStation: number, destinationName: string) => ({
    direction,
    timeToStation,
    destinationName,
  })

  it('keeps the next three eastbound, soonest first', () => {
    const json = [
      train('inbound', 106, 'Ealing Broadway Underground Station'),
      train('outbound', 886, 'Epping Underground Station'),
      train('outbound', 345, 'Epping Underground Station'),
      train('outbound', 1500, 'Hainault Underground Station'),
      train('outbound', 2000, 'Epping Underground Station'),
    ]
    expect(parseArrivals(json, central)).toEqual([
      { seconds: 345, minutes: 5, to: 'Epping' },
      { seconds: 886, minutes: 14, to: 'Epping' },
      { seconds: 1500, minutes: 25, to: 'Hainault' },
    ])
  })
  it('uses the other direction name at Acton Central', () =>
    expect(
      parseArrivals(
        [
          train('outbound', 551, 'Richmond (London) Rail Station'),
          train('inbound', 419, 'Willesden Junction Rail Station'),
        ],
        mildmay,
      ),
    ).toEqual([{ seconds: 419, minutes: 6, to: 'Willesden Jn' }]))
  it('copes with no trains and with rubbish', () => {
    expect(parseArrivals([], central)).toEqual([])
    expect(parseArrivals([null, { direction: 'outbound' }], central)).toEqual([])
    expect(parseArrivals({ message: 'error' }, central)).toBeNull()
  })

  const line = (id: string, ...s: [number, string, string?][]) => ({
    id,
    lineStatuses: s.map(([statusSeverity, statusSeverityDescription, reason]) => ({
      statusSeverity,
      statusSeverityDescription,
      reason,
    })),
  })
  it('reads each line and tidies the reason', () =>
    expect(
      parseStatus([
        line('central', [9, 'Minor Delays', 'Central Line: Minor delays between White City and Ealing']),
        line('mildmay', [10, 'Good Service']),
      ]),
    ).toEqual({
      central: { level: 'minor', text: 'Minor delays', reason: 'Minor delays between White City and Ealing' },
      mildmay: { level: 'good', text: 'Good service', reason: '' },
    }))
  it('shows the worst when a line has several', () =>
    expect(
      parseStatus([line('central', [9, 'Minor Delays'], [3, 'Part Suspended'], [10, 'Good Service'])])?.central?.text,
    ).toBe('Part suspended'))
  it('treats the overnight closure as ended, not as a problem', () =>
    expect(parseStatus([line('central', [20, 'Service Closed'])])?.central).toMatchObject({
      level: 'ended',
      text: 'Service ended',
    }))
  it('refuses a broken answer', () => expect(parseStatus({ oops: true })).toBeNull())
  it('skips lines it doesn’t show, and statuses it can’t read', () =>
    expect(
      parseStatus([
        null,
        line('victoria', [10, 'Good Service']),
        { id: 'central', lineStatuses: [null, { statusSeverity: 'bad' }] },
        line('mildmay', [10, 'Good Service']),
      ]),
    ).toEqual({ mildmay: { level: 'good', text: 'Good service', reason: '' } }))
})

describe('trying again after a failed fetch', () => {
  it('retries quickly at first, then backs off', () =>
    expect([1, 2, 3, 4].map((n) => retryDelay(n, 20 * 60_000))).toEqual([10_000, 20_000, 40_000, 80_000]))
  it('never waits longer than the usual pace', () => {
    expect(retryDelay(30, 20 * 60_000)).toBe(20 * 60_000)
    expect(retryDelay(3, 30_000)).toBe(30_000)
  })
})

describe('opening a screen with live values again', () => {
  const every = 30_000
  it('asks at once when there is nothing yet, or it is due', () =>
    expect([untilDue(0, 1_000_000, every), untilDue(1_000_000, 1_030_000, every)]).toEqual([0, 0]))
  it('waits out the rest when it was fetched a moment ago', () =>
    expect(untilDue(1_000_000, 1_010_000, every)).toBe(20_000))
  it('never waits longer than usual if the clock was put back', () =>
    expect(untilDue(9_000_000, 1_000_000, every)).toBe(every))
})

describe('a share typed by hand', () => {
  it.each(['0', '0.0', '0.00', ' 00 '])('accepts nothing at all, written as %j', (text) =>
    expect(parseShare(text)).toBe(0),
  )
  it('reads other amounts as usual', () => {
    expect(parseShare('42')).toBe(4200)
    expect(parseShare('abc')).toBeNull()
    expect(parseShare('')).toBeNull()
  })
})

describe('moving to the secure address', () => {
  it.each([
    'localhost',
    '127.0.0.1',
    '10.0.0.7',
    '192.168.1.20',
    '172.16.4.1',
    '172.31.255.1',
    '[::1]',
    'jays-mac.local',
  ])('leaves %s alone', (host) => expect(isHomeAddress(host)).toBe(true))
  it.each([
    'home-hub.example.workers.dev',
    '172.32.0.1',
    '11.0.0.1',
    '192.169.1.1',
    'localhost.evil.com',
    '10.evil.com',
    'notlocal',
  ])('moves %s to the secure address', (host) => expect(isHomeAddress(host)).toBe(false))
})
