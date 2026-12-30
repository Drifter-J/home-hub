import type { Preview } from '@storybook/react-vite'
import '../src/index.css'

/* As index.html sets it. */
document.documentElement.classList.add('dark')
document.documentElement.lang = 'en-GB'

export default {
  parameters: {
    layout: 'padded',
    viewport: {
      options: { phone: { name: 'Phone', styles: { width: '390px', height: '844px' }, type: 'mobile' } },
    },
  },
  globalTypes: {
    me: {
      description: 'Whose phone this is, which sets the accent',
      toolbar: {
        title: 'Signed in as',
        icon: 'user',
        dynamicTitle: true,
        items: [
          { value: 'nobody', title: 'Nobody' },
          { value: 'meldee', title: 'Meldee' },
          { value: 'jaye', title: 'Jaye' },
        ],
      },
    },
  },
  initialGlobals: { me: 'jaye', viewport: { value: 'phone' } },
  decorators: [
    (story, { globals }) => {
      /* On the page itself, as PhoneApp does, so sheets get it too. */
      const page = document.documentElement
      if (globals.me === 'nobody') delete page.dataset.me
      else page.dataset.me = String(globals.me)
      return story()
    },
  ],
} satisfies Preview
