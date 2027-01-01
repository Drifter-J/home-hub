import type { StorybookConfig } from '@storybook/react-vite'

/** The design system: every part and shared design value on a page of its own. It never reaches the app people load. */
export default {
  stories: ['../src/**/*.stories.tsx'],
  framework: '@storybook/react-vite',
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  /* The app is always dark, and its page colour comes from index.css. */
  features: { backgrounds: false },
  /* The app's public files stay out. Its `_headers` stop pages being framed, and Storybook draws each story in a frame. */
  staticDirs: (dirs = []) => dirs.filter((dir) => typeof dir === 'string' || !dir.from.endsWith('/public')),
  /* Stories keep everything in the browser, whatever this computer's own settings say: no account, no database. */
  viteFinal: (config) => ({
    ...config,
    define: { ...config.define, 'import.meta.env.VITE_LOCAL_ONLY': JSON.stringify('1') },
  }),
} satisfies StorybookConfig
