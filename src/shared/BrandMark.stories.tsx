import type { Meta, StoryObj } from '@storybook/react-vite'
import { BrandMark } from './BrandMark'

export default { title: 'Brand mark' } satisfies Meta

export const Mark: StoryObj = { render: () => <BrandMark label="Home hub" /> }
