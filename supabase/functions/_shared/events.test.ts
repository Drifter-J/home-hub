import { describe, expect, it } from 'vitest'
import { changesTo, newEvent, toPlans, type GoogleEvent, type PlanRow } from './events.ts'

const calendars = { meldee: 'meldee@example.com', jaye: 'jaye@example.com' }
const at = (dateTime: string) => ({ dateTime })
const base = (over: Partial<GoogleEvent> = {}): GoogleEvent => ({
  id: 'abc',
  iCalUID: 'abc@google.com',
  status: 'confirmed',
  summary: 'Dinner',
  organizer: { email: calendars.jaye, self: true },
  start: at('2027-01-18T19:00:00Z'),
  end: at('2027-01-18T20:30:00Z'),
  ...over,
})
/** Jaye invites Meldee: a copy on each calendar. */
const invitation = (reply: string) => {
  const guests = (self: string) => [
    { email: calendars.jaye, responseStatus: 'accepted', ...(self === calendars.jaye && { self: true }) },
    { email: calendars.meldee, responseStatus: reply, ...(self === calendars.meldee && { self: true }) },
  ]
  return {
    jaye: [base({ attendees: guests(calendars.jaye) })],
    meldee: [base({ organizer: { email: calendars.jaye }, attendees: guests(calendars.meldee) })],
  }
}
const one = async (jaye: GoogleEvent[], meldee: GoogleEvent[] = []) =>
  (await toPlans({ jaye, meldee }, calendars)).plans

describe('invitations between the two', () => {
  it('shows an unanswered one once, for both, as tentative', async () => {
    const plans = await one(invitation('needsAction').jaye, invitation('needsAction').meldee)
    expect(plans).toHaveLength(1)
    expect(plans[0]).toMatchObject({ owner: 'both', tentative: true, google: 'open' })
  })
  it('shows an accepted one once, for both', async () => {
    const plans = await one(invitation('accepted').jaye, invitation('accepted').meldee)
    expect(plans).toHaveLength(1)
    expect(plans[0]).toMatchObject({ owner: 'both', tentative: false })
  })
  it('keeps the same plan when it is accepted, so it changes instead of being replaced', async () => {
    const [asked] = await one(invitation('needsAction').jaye, invitation('needsAction').meldee)
    const [accepted] = await one(invitation('accepted').jaye, invitation('accepted').meldee)
    expect(asked?.id).toBe(accepted?.id)
  })
  it('goes back to one person when the other says no', async () => {
    const plans = await one(invitation('declined').jaye, invitation('declined').meldee)
    expect(plans).toEqual([expect.objectContaining({ owner: 'jaye', tentative: false })])
  })
  it('counts an invitation that has not reached the other calendar yet', async () => {
    expect(await one(invitation('needsAction').jaye)).toEqual([
      expect.objectContaining({ owner: 'both', tentative: true }),
    ])
  })
  it('changes the organiser’s copy, whoever that is', async () => {
    const { links } = await toPlans(invitation('accepted'), calendars)
    expect(links).toEqual([expect.objectContaining({ calendar_id: calendars.jaye })])
  })
})

describe('other events', () => {
  it('keeps two plans that only look alike apart', async () => {
    const other = base({ id: 'xyz', iCalUID: 'xyz@google.com', organizer: { self: true } })
    expect((await one([base()], [other])).map((p) => p.owner)).toEqual(['meldee', 'jaye'])
  })
  it('leaves out cancelled and turned-down events', async () => {
    const no = base({
      organizer: { email: 'friend@example.com' },
      attendees: [{ email: calendars.jaye, self: true, responseStatus: 'declined' }],
    })
    expect(await one([base({ status: 'cancelled' }), no])).toEqual([])
  })
  it('locks someone else’s event, and one with other guests', async () => {
    const theirs = base({
      organizer: { email: 'friend@example.com' },
      attendees: [{ email: calendars.jaye, self: true, responseStatus: 'needsAction' }],
    })
    const party = base({ id: 'p', iCalUID: 'p', attendees: [{ email: 'friend@example.com' }] })
    const plans = await one([theirs, party])
    expect(plans[0]).toMatchObject({ owner: 'jaye', tentative: true, google: 'locked' })
    expect(plans[1]).toMatchObject({ google: 'locked' })
  })
  it('never passes on the name of a private event', async () => {
    const [plan] = await one([base({ visibility: 'private', summary: 'Secret' })])
    expect(plan).toMatchObject({ title: 'Busy', google: 'locked' })
    expect(JSON.stringify(plan)).not.toContain('Secret')
  })
  it('tells the days of a repeating plan apart, even one that was moved', async () => {
    const day = (date: string, start = date) =>
      base({
        id: `abc_${date}`,
        recurringEventId: 'abc',
        originalStartTime: at(`${date}T19:00:00Z`),
        start: at(`${start}T19:00:00Z`),
        end: at(`${start}T20:00:00Z`),
      })
    const plans = await one([day('2027-01-18'), day('2027-01-25', '2027-01-26')])
    expect(new Set(plans.map((p) => p.id)).size).toBe(2)
    expect(plans.map((p) => [p.date, p.google])).toEqual([
      ['2027-01-18', 'repeat'],
      ['2027-01-26', 'repeat'],
    ])
  })
  it('cuts a very long name and fills in a missing one', async () => {
    const plans = await one([base({ summary: 'x'.repeat(500) }), base({ id: 'b', iCalUID: 'b', summary: undefined })])
    expect(plans.map((p) => p.title.length)).toEqual([200, 'No title'.length])
  })
  it('never cuts an emoji in half, which the database would refuse', async () => {
    const [plan] = await one([base({ summary: `${'x'.repeat(199)}🎂 and more` })])
    expect(plan?.title).toBe(`${'x'.repeat(199)}🎂`)
  })
})

describe('days and times', () => {
  const times = async (start: string, end: string) =>
    (await one([base({ start: at(start), end: at(end) })])).map((p) => [p.date, p.start_min, p.end_min])

  it('uses London time in winter, in summer and for another time zone', async () => {
    expect(await times('2027-01-18T19:00:00Z', '2027-01-18T20:30:00Z')).toEqual([['2027-01-18', 1140, 1230]])
    expect(await times('2027-07-18T19:00:00+01:00', '2027-07-18T20:00:00+01:00')).toEqual([['2027-07-18', 1140, 1200]])
    expect(await times('2027-01-18T09:00:00+09:00', '2027-01-18T10:00:00+09:00')).toEqual([['2027-01-18', 0, 60]])
  })
  it('ends at midnight on the same day', async () =>
    expect(await times('2027-01-18T22:00:00Z', '2027-01-19T00:00:00Z')).toEqual([['2027-01-18', 1320, 1440]]))
  it('splits a plan that runs past midnight', async () =>
    expect(await times('2027-01-18T22:00:00Z', '2027-01-19T01:00:00Z')).toEqual([
      ['2027-01-18', 1320, 1440],
      ['2027-01-19', 0, 60],
    ]))
  it('gives one with no length something to draw, and copes with the clocks going back', async () => {
    expect(await times('2027-01-18T19:00:00Z', '2027-01-18T19:00:00Z')).toEqual([['2027-01-18', 1140, 1155]])
    expect(await times('2027-10-31T00:30:00Z', '2027-10-31T01:15:00Z')).toEqual([['2027-10-31', 90, 105]])
  })
  it('shows a holiday on every day it covers, and not the day after', async () => {
    const plans = await one([base({ start: { date: '2027-03-27' }, end: { date: '2027-03-30' } })])
    expect(plans.map((p) => p.date)).toEqual(['2027-03-27', '2027-03-28', '2027-03-29'])
    expect(plans.every((p) => p.google === 'locked' && p.start_min === null)).toBe(true)
  })
})

describe('sending to Google', () => {
  const plan: PlanRow = {
    id: 'a'.repeat(24),
    owner: 'both',
    title: 'Ramen',
    date: '2027-07-18',
    start_min: 1140,
    end_min: 1440,
    tentative: false,
    google: 'open',
  }
  it('invites the other person, and reads back as the same plan', async () => {
    const event = newEvent(plan, 'jaye', calendars)
    expect(event.attendees.map((a) => a.email)).toEqual([calendars.jaye, calendars.meldee])
    expect(event.end).toMatchObject({ dateTime: '2027-07-19T00:00:00', timeZone: 'Europe/London' })
    const back = await one([{ ...event, start: at('2027-07-18T19:00:00+01:00'), end: at('2027-07-19T00:00:00+01:00') }])
    expect(back).toEqual([{ ...plan, tentative: true }])
  })
  it('an all-day plan ends the day after, and empties the old time', () =>
    expect(newEvent({ ...plan, start_min: null, end_min: null }, 'jaye', calendars)).toMatchObject({
      start: { date: '2027-07-18', dateTime: null },
      end: { date: '2027-07-19', dateTime: null },
    }))
  it('sends only what changed', () => {
    expect(changesTo(base(), plan, { ...plan, title: 'Udon' }, 'jaye', calendars)).toEqual({ summary: 'Udon' })
    expect(changesTo(base(), plan, plan, 'jaye', calendars)).toEqual({})
  })
  it('does not mistake a copy made in Google for the plan', async () => {
    const event = { ...newEvent(plan, 'jaye', calendars), start: { date: '2027-07-18' }, end: { date: '2027-07-19' } }
    const plans = await one([event, { ...event, id: 'copy', iCalUID: 'copy' }])
    expect(new Set(plans.map((p) => p.id)).size).toBe(2)
  })
})
