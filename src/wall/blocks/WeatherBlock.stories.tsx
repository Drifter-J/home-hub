import type { Meta, StoryObj } from '@storybook/react-vite'
import { forecast, MILD, NOW, RAINY, WARM } from '../../../.storybook/home'
import { WallPart } from '../../../.storybook/wallPart'
import { WeatherBlock } from './WeatherBlock'

const at = NOW.getTime()

const meta = {
  title: 'Wall weather',
  component: WeatherBlock,
  tags: ['wall-part'],
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'wall' } },
  args: { now: NOW, weather: { value: MILD, at, failed: false } },
  decorators: [(Story) => <WallPart>{Story()}</WallPart>],
} satisfies Meta<typeof WeatherBlock>
export default meta
type Story = StoryObj<typeof meta>

export const Mild: Story = {}

/** Raining now and for the afternoon, so an umbrella too. */
export const Rain: Story = { args: { weather: { value: RAINY, at, failed: false } } }

export const Warm: Story = { args: { weather: { value: WARM, at, failed: false } } }

/** Every kind of sky the forecast can name, across the four times shown. */
export const SnowFogAndStorm: Story = {
  args: {
    weather: {
      value: forecast((hour) => ({
        degrees: hour - 14,
        feelsLike: hour - 18,
        code: hour < 13 ? 73 : hour < 17 ? 45 : hour < 21 ? 95 : 1,
        rainChance: hour >= 17 && hour < 21 ? 90 : 10,
      })),
      at,
      failed: false,
    },
  },
}

/** Nothing has arrived, or what did is over three hours old. */
export const Unavailable: Story = { args: { weather: { value: null, at: 0, failed: true } } }
