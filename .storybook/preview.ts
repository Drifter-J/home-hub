import type { Preview } from '@storybook/react-vite'
import { sb } from 'storybook/test'
import '../src/index.css'
import { listName } from '../src/shared/data/todos'
import { ownerName, PEOPLE, personNumber } from '../src/shared/people'
import { given, signedInAs } from './home'

/*
 * Everything a screen gets from outside: saved data and the account, weather and trains, the quote, and the time.
 * Each still works as written, on a home that is empty and stays in this browser, until a story says what it gives:
 * see `home.ts`. Nothing here asks the internet for anything.
 */
sb.mock(import('../src/shared/data/store.ts'), { spy: true })
sb.mock(import('../src/shared/live/hooks.ts'), { spy: true })
sb.mock(import('../src/shared/live/useQuote.ts'), { spy: true })
sb.mock(import('../src/shared/useNow.ts'), { spy: true })

/* As index.html sets it. */
document.documentElement.classList.add('dark')
document.documentElement.lang = 'en-GB'

/* The design system knows people by number, so every part in Storybook does too. The app keeps their names. */
Object.assign(ownerName, { both: 'Shared' })
for (const person of PEOPLE) ownerName[person] = listName[person] = `Person ${personNumber[person]}`

export default {
  parameters: {
    layout: 'padded',
    viewport: {
      options: {
        phone: { name: 'Phone', styles: { width: '390px', height: '844px' }, type: 'mobile' },
        /* The wall is drawn at this size and scaled to fit the Samsung. */
        wall: { name: 'Wall', styles: { width: '1080px', height: '1920px' }, type: 'tablet' },
      },
    },
  },
  globalTypes: {
    person: {
      description: 'Whose phone this is, which sets the accent',
      toolbar: {
        title: 'Signed in as',
        icon: 'user',
        dynamicTitle: true,
        items: [
          { value: 'nobody', title: 'Nobody' },
          ...PEOPLE.map((person) => ({ value: String(personNumber[person]), title: ownerName[person] })),
        ],
      },
    },
  },
  initialGlobals: { person: '2', viewport: { value: 'phone' } },
  /* Before every story: an empty home on a set day, with the phone in the hands of whoever the toolbar says. */
  beforeEach: ({ globals }) => {
    given()
    signedInAs(PEOPLE.find((person) => String(personNumber[person]) === globals.person) ?? null)
  },
  decorators: [
    (story, { globals }) => {
      /* On the page itself, as PhoneApp does, so sheets get it too. */
      const page = document.documentElement
      if (globals.person === 'nobody') delete page.dataset.person
      else page.dataset.person = String(globals.person)
      return story()
    },
  ],
} satisfies Preview
