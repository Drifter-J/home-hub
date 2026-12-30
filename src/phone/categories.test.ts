import { expect, it } from 'vitest'
import { categoryOf } from './categories'

it.each([
  ['Lidl - milk, eggs', 'Groceries'],
  ['Coffee beans', 'Groceries'],
  ['Pub dinner', 'Dining out'],
  ['Coffee', 'Dining out'],
  ['Cinema tickets', 'Entertainment'],
  ['Hyperoptic (Jan)', 'Bills'],
  ['Lanten', 'Bills'],
  ['COUNCIL TAX - Jan', 'Bills'],
  ['⚡️Aug', 'Bills'],
  ['💦Dec-Mar', 'Bills'],
  ['Cleaner x 5', 'Cleaning'],
  ['Taxi', 'Etc'],
  ['Display stand', 'Etc'],
  ['Train tickets', 'Etc'],
  ['Gold mine', 'Etc'],
])('%s is %s', (title, category) => expect(categoryOf(title)).toBe(category))
