import type { Preview } from '@storybook/react-vite'
import '../src/index.css'
import { ownerName, PEOPLE, personNumber } from '../src/shared/people'

/* As index.html sets it. */
document.documentElement.classList.add('dark')
document.documentElement.lang = 'en-GB'

/* The design system knows people by number, so every part in Storybook does too. The app keeps their names. */
Object.assign(ownerName, { both: 'Shared' })
for (const person of PEOPLE) ownerName[person] = `Person ${personNumber[person]}`

export default {
  parameters: {
    layout: 'padded',
    viewport: {
      options: { phone: { name: 'Phone', styles: { width: '390px', height: '844px' }, type: 'mobile' } },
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
