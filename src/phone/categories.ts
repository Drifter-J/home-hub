import type { Category, Expense } from '@/shared/data/types'

/**
 * What kind of cost an expense is, guessed from its name. The first line with a matching word wins, so the
 * more telling words come first: "coffee beans" are shopping, though "coffee" is a cafe.
 *
 * Shops and everyday words only, never the names of people. A word also matches with an s on the end.
 */
const WORDS: [Category, string][] = [
  [
    'Bills',
    'electric|electricity|internet|broadband|hyperoptic|lanten|council|tax|axa|insurance|water bill|ring monthly',
  ],
  ['Cleaning', 'cleaner|cleaning'],
  [
    'Groceries',
    'coffee beans|beans|supermarket|water filter|filter|brita|toilet paper|wipes|dettol|mop|shower gel|persil',
  ],
  ['Bills', 'water'],
  [
    'Groceries',
    'supplement|collagen|vitamin|magnesium|iron|meds|medicine|h&b|boots|oseyo|h mart|seoul plaza|japan centre',
  ],
  ['Entertainment', 'opera|play|playhouse|musical|theatre|cinema|odeon|vue|comicon|pride|gig|concert|museum'],
  ['Dining out', 'dinner|lunch|brunch|breakfast|restaurant|deliveroo|dominos|mcdonalds|starbucks|pizza|burger|taco'],
  ['Dining out', 'pub|drink|beer|wine|alcohol|cafe|coffee|decaf|decaff|latte|bakery|dim sum|pho|bao|tonkutsu|seafood'],
  ['Dining out', 'thai|greek|italian|tunisian|malaysian|sri lankan|three uncles|3 uncles|3 unc'],
  ['Groceries', 'grocery|groceries|lidl|aldi|tesco|sains|sainsburys|waitrose|m&s|iceland|morrison|co-op|ginger pig'],
  [
    'Groceries',
    'amazon fresh|hotpot|milk|bread|sourdough|chicken|pork|salmon|egg|cheese|yoghurt|pasta|noodle|dumpling',
  ],
  ['Groceries', 'mushroom|salad|spinach|cucumber|onion|grape|avocado|strawberry|kimchi|honey|jam|matcha|parkway green'],
  /* Getting about has no category of its own. It comes before tickets, so a train ticket isn't a night out. */
  ['Etc', 'train|tube|tfl|bus|flight|taxi|uber'],
  ['Entertainment', 'ticket'],
]

/*
 * Whole words, so "tax" isn't found in "taxi". The pictures people use for a bill can touch the next word.
 * The start is matched without a lookbehind: Safari before 16.4 has none, and would fail to load Money at all.
 */
const TESTS = [
  ['Bills', /[⚡💦]/u] as const,
  ...WORDS.map(([category, words]) => [category, new RegExp(`(?:^|\\P{L})(?:${words})s?(?!\\p{L})`, 'iu')] as const),
]

export const categoryOf = (title: string): Category => TESTS.find(([, words]) => words.test(title))?.[0] ?? 'Etc'

/** The one someone chose, or the guess. */
export const categoryFor = ({ category, title }: Pick<Expense, 'category' | 'title'>): Category =>
  category ?? categoryOf(title)
