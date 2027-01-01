---
paths:
  - "src/**/*.{tsx,css}"
---

# Tailwind and styling

Rules marked (test) are enforced by `src/shared/designRules.test.ts`.

## Colour
- Every colour lives in `src/index.css` and is used by its job. No colour codes anywhere else, and none of shadcn's names, such as `bg-primary`. (test)
- Surfaces: `page`, `card` on it, `fill` on that. Lines: `edge`, and `edge-strong` for an outline that has to be found. Words: `ink`, `ink-quiet`, `ink-off`, and `page` on a coloured fill.
- People are numbers here: `person-1`, `person-2`, and `shared` for both. Names and who has which number are in `src/shared/people.ts` only. For another person, add a `person-` colour and its accent to `index.css`, then let `npm run check` point out the lists in `people.ts` and `src/phone/styles.ts` that need them.
- Don't use Tailwind's own colours, such as `bg-red-500`. (test)
- Need a new colour? Add it to `index.css` with a role name, not a colour name.
- `delay` and `stop` are for trains only. `failed` is only for the mark on a failed toast. `festive` is for themes only.
- The app is always dark, so don't write `dark:` variants. (test)

## Component tiers
`design/refresh.html` draws every tier. Nothing is styled outside them.

Rules marked (types) are enforced by `npm run check`: `Button` in `src/components/ui/button.tsx` has no other variants or sizes.

Buttons are `<Button variant="…">`. The tier sets the height, corners and text, so don't override them with classes. (test)
- `variant="primary"` (the default), `"secondary"`, `"tertiary"` or `"quiet"`. There are no others. (types)
- `size="icon"` makes any of them the 44px circle: with `primary` for the screen's main action, otherwise with `tertiary`.
- A link that looks like a button takes its classes from `buttonVariants({ variant })`.

Buttons:
- Every control is 44px high with 12px corners: every button, text field, dropdown, time chip and segment frame. They always line up, and nothing smaller is comfortable to tap.
- Width comes from the place, never from a class. Side by side, buttons go in a `ButtonRow`, which makes them equal (`chips` for small choices, 8px apart instead of 12px). Alone in a card or sheet, a button fills it. Beside a title or in a list row, it is as wide as its words. (test)
- Primary: the one main action. Accent fill, dark text, 16px bold.
- Secondary: the alternative beside a primary, such as Settle up, Delete or Reset. Same size and text, 1px outline, no fill.
- Tertiary: small choices, such as segment options, time chips and "Add time". Grey fill, 15px semibold.
- Quiet: a text-only action inside a card, such as "Add a plan". No fill or outline, accent text, 15px semibold.
- Icon: a 44px circle. Accent fill only when it is the screen's primary, such as the + on Calendar. Otherwise grey.
- One primary per screen or sheet. A second important action is secondary, never a second primary.
- The accent is the signed-in person's colour. Before anyone signs in, it is off-white.
- Solid colour means a button to press. A selected choice is a tint with an edge of the same colour: `selectedClass` in the accent, or `ownerSelected` when it chooses a person.
- Focus is one ring everywhere: `focus-ring`, or `focus-ring-inside` where a scrolling part would cut it off. Never write a `focus-visible:` style. (test)

Surfaces:
- Level 0, page: the background.
- Level 1, card or sheet: one step lighter, 1px border, 24px corners, 16px padding.
- Level 2, field or well: back to the page colour inside a card or sheet. 44px high, 12px corners, 16px text. A well's rows are 44px each.
- A dropdown (`Dropdown` in `src/phone/parts.tsx`) is a level-2 field. While open it has an accent edge and a turned arrow. Its list opens under it, or above when there is no room: solid, 1px `border-edge-strong` edge, 16px corners, no shadow, rows 44px high. For two to four short choices, use `Segmented`.
- Level 3, chip or badge: grey fill, 10px corners, 12px bold. Not tappable.
- Glass (`glass` in `index.css`) is only for what floats over a screen that scrolls: the tab bar and the toast. Cards, fields, sheets and a dropdown's list are solid. No other blur, and no gradients. (test)
- Words on glass are `text-ink` or `text-accent`, never `text-ink-quiet`, which is lost when something bright passes behind. A fill on glass is `bg-glass-fill`. Glass turns solid for anyone who asks their phone for less transparency.
- Corners: `rounded-md` is 10px, `rounded-lg` 12px (every control), `rounded-xl` 16px (a dropdown's list and the toast) and `rounded-3xl` 24px.
- The toast (`Toast` in `src/phone/shell.tsx`) is a bar, not a card: 52px high, 16px corners, `glass` and `shadow-float`. Its Undo is a quiet button 4px inside it, which is why the corners are 16px.
- The toast sits above the tab bar. While a sheet is open it sits at the top of the screen instead (`sheet-open:` in `index.css`), in the 88px that `BottomSheet` always leaves free above itself, so it never lies over a field of the sheet. A dropdown's list is drawn over it.
- A toast is one of two kinds. Done: a tick in the accent, with Undo when the change can be taken back. Failed (`say(text, 'failed')`): a warning mark in `text-failed`, and never an Undo. Only the mark is red: the edge, fill and words are the same for both.
- Edges: `border-edge` for a card, field or sheet, `border-edge-strong` for a secondary button's outline.
- Grey fill is `bg-fill`.
- Only the tab bar, toast and sheets cast a shadow: `shadow-float` and `shadow-sheet`.

Text:
- Primary: off-white. Titles, sheet titles, figures and everything else at 16px.
- Secondary: grey-blue. Summaries, labels and details.
- Tertiary: badges and hour marks.

## Type scale
- Figures: 40px.
- Screen titles: 34px. Each has a one-line summary under it.
- Sheet titles: 24px.
- Everything else in primary text: 16px.
- Summaries: 15px.
- Labels and details: 13px.
- Badges and hour marks: 12px.
- Tab labels: 11px.
- No other sizes on the phone, with one exception: the app's name on the sign-in page is 44px (`text-wordmark`). Nothing else uses it.

In classes these are `text-figure`, `text-title`, `text-sheet`, `text-base`, `text-summary`, `text-label`, `text-badge` and `text-tab`.
- Don't write a size of your own, such as `text-[13px]`. (test)
- A new size is added to `index.css` and to the list in `src/lib/utils.ts`, or `cn()` takes it for a colour and drops it.

## The accent
- `bg-accent` and `text-accent` are the signed-in person's colour, and off-white when nobody is signed in.
- `PhoneApp` sets it once, on the page. Don't set `--accent` anywhere else. The wall never uses it.

## Motion
- A press scales a button down a little, a sheet slides up with `ease-settle`, and a toast fades in.
- The time wheel's numbers follow the scroll by CSS (`wheel-number` in `index.css`), so a size never jumps. Anything else that moves under a finger should do the same, never by state.
- Every animation is switched off for Reduce Motion with `motion-reduce:` or `motion-safe:`.

## Spacing
One value per job, the same in every section.
- Phone gaps, and no others (test):
  - 4px, `gap-1`: a heading and its detail.
  - 8px, `gap-2`: a label and its field, small choices in a row.
  - 12px, `gap-3`: things in a card or in a row.
  - 16px, `gap-4`: fields in a form, and cards on a screen. Also the screen edge and a card's padding.
  - 24px, `gap-6`: a screen's title and its cards.
- The parts set these, not the screens: `Card` spaces what it holds, `CardStack` a screen's cards, and `CardHeader` keeps a card's name and its explanation together.
- Wall: 48px screen edge, 32px card padding, 28px between cards, 32px between items in a card.
- Cards that sit side by side or do the same job share a height: Home's weather and trains cards, and the wall's weather, trains and quote cards at 200px each.

## Classes
- Write whole class names. Tailwind can't see names built from pieces, such as `p-${size}`. For a fixed choice, look it up in an object of full names. (test)
- Values only known while running, such as a plan's position, go in `style`.
- Join and override classes with `cn()`, imported from `@/lib/utils`.
- Use `cva` when a part has named variants.
- Repeated markup becomes a component. Don't use `@apply` to invent new class names. (test)
- Prefer `gap` on the parent over margins on the children.
- Use the standard spacing and text sizes. An exact value like `w-[37px]` needs a good reason.
- Oxfmt sorts the classes. Don't order them by hand.

## Phones
- Design for a 390px-wide iPhone first. Nothing scrolls sideways.
- Things you tap are at least 44px (`min-h-11`), with space between them.
- Text you type into is at least 16px (`text-base`), or the iPhone zooms in.
- Keep clear of the notch and home bar with `env(safe-area-inset-*)`.
- Use `min-h-dvh`, not `h-screen`. (test)
- Never rely on hover. Use `focus-ring`, and style `active` too.

## The wall
- It is drawn at a fixed 1080 × 1920 and scaled to fit, so its layout uses plain CSS in pixels in `src/wall/wall.css`. This is the one exception to using Tailwind.
- It still takes every colour from `index.css`.
- No shadcn/ui parts on the wall.
- No text smaller than 17px at full size.
- It uses the same tiers at twice the size, and has no buttons.
- Its date and clock share one line at 46px above the cards, and the date shows the month.
- Every block is a level-1 card: `--card` with a 1px `--edge` edge, 40px corners and 32px padding. A plan on the hour grid has 16px corners, a chip or badge 14px.
- Under the date line come the calendar and the to-dos (300px wide), then one 200px row for each card below them: weather, trains and the quote. The top row takes the height that is left, so a card that is missing gives its space to the calendar's hour grid.
- Spacing: 48px screen edge, 28px between cards, 32px between the groups in a card, 14px between the things in a group.
- The quote card holds two lines at 38px beside its mark, or three at 26px. The quote's size follows its length, by `quoteLength` in `src/shared/live/quote.ts`, so that the longest the server sends, 110 characters, still fits. The credit sits in the bottom corner, and the card is left out when there is no quote.
- Nothing scrolls, so every card must hold the most it can be given. A word with nowhere to break is broken at the end of its line (`overflow-wrap: anywhere` on `.wall`), and text that can't wrap is cut short with an ellipsis. A new kind of text gets a story with a 100-character word in it (`LONG_WORD` in `.storybook/home.ts`).
- The to-dos card shows three to-dos a list. With a quote on the wall it is 228px shorter, and the third to-do in a list keeps its title to one line when it has a date under it. The sums are in `wall.css`: do them again before changing a size there.
- A plan's time is never cut off: the "?" after it is how a time says its plan isn't accepted yet. Plans in the two narrow day columns have 6px beside their words instead of 10px, and three plans at once there show no time.
- Through 2027 a 160px strip of dotted scenes sits at the top of the calendar card: Mel, Jay and the goat, drawn on a canvas by `src/wall/scenes/`. `design/dotted-scenes.html` is the approved look. `pick.ts` there says when each plays: the quiet night when the forecast says the sun is down, the rain when it says rain this hour, each in turn with one of the other six.
- A plan is tinted with its owner's colour by `color-mix` with `--card`: 16% for the fill, 45% for the edge, and the owner's colour itself for the time. Never a solid block of a person's colour.
- Type, and no other sizes:
  - 132px: the temperature now.
  - 76px: the next train.
  - 46px: the date and the clock.
  - 44px: what to wear, and a paused card's heading.
  - 38px: the quote, when it is 75 characters or fewer.
  - 34px: the trains after the next.
  - 30px: temperatures later on, a short message in place of a block, and a quote of 76 to 90 characters.
  - 26px: station names, details under a heading, "min" beside the next train, and a quote of 91 to 110 characters.
  - 24px: day names, to-dos and the quote's author.
  - 22px: plan titles and list headings.
  - 20px: chips, plans on the listed days, slot labels, destinations and line names.
  - 19px: hour marks.
  - 18px: times, due dates, counts such as "+2 more", train status badges, plans that share a column, and the quote's credit.

## shadcn/ui
- Restyle through the colours in `index.css` first, then with variants. Avoid one-off overrides where a part is used.
- Files in `src/components/ui/` are ours to edit, but keep edits small and commented so updates stay easy.
- Check here, and in Storybook (`npm run storybook`), for an existing part before building one.
- A part added by shadcn comes with its own colour names: change them to ours. Take care with its `accent`, which is our `fill`.
- A part added by shadcn imports `cn` from `"cn"`. Change that to `@/lib/utils`, which knows our text sizes.

## Stories
- Every part has a `*.stories.tsx` file beside it, with a story for each state: empty, filled, focused, disabled and open, where it has them.
- Every phone screen has one too, drawn in the app with its tab bar, and so do the wall and each of its cards. A change to how a screen looks in some state changes or adds that state's story.
- A screen's story says what it is given with `given()` from `.storybook/home.ts`, in its `beforeEach`: saved data, the account, weather, trains, the quote and the time. Add sample data there, not in the story. No real names, and no quote that somebody really said.
- The wall's stories are tagged `wall`, and a single card's `wall-part` inside `WallPart` from `.storybook/wallPart.tsx`, so their pictures are the wall's width.
- A new part, or a new state of one, gets its story in the same commit, and its picture before merging.
- A failed Looks check is never merged. Fix the part, or accept the new pictures with `npm run accept:looks` if the change was meant. Delete the picture of a story that is gone.
- A Focused story uses `focused()` from `.storybook/focused.ts`, so the ring shows in Storybook whatever was clicked last.
- Pictures have to come out the same every time: set dates and text, and nothing random.
- Use only classes the app already uses, or they are added to the app's own CSS.
- Colours, corners and shadows are read from `index.css`, so they need no story. A new text size is added to `src/shared/type.stories.tsx`.
