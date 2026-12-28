---
paths:
  - "src/**/*.{ts,tsx}"
---

# React and TypeScript

Rules marked (lint) or (types) are enforced by `npm run check`.

## Components
- One job per component. Split it when it has two reasons to change, not because it is long.
- Function components with a typed props object. No `React.FC`.
- Never define a component inside another component. (lint)
- Prefer passing `children` over adding more on/off props.
- Keep logic out of components: put calculations in plain functions in a `.ts` file and test those. `src/wall/lanes.ts` is the pattern.

## State
- Work it out while rendering if you can. Don't store what can be calculated from props or other state.
- Keep state in the lowest component that needs it. Lift it only when two components share it.
- Related values that change together go in one object or a reducer.
- Use the setter's function form when the new value depends on the old one.
- Never change state objects or arrays in place.
- Server data is not local state. Once Supabase is in, keep it in the data layer and don't copy it into `useState`.

## Effects
- Effects are only for things outside React: timers, browser events, the network, storage, canvas.
- Not for reacting to a click (use the handler) or for calculating values (do it while rendering).
- Every effect that starts something returns a function that stops it. The wall runs for weeks, so a leak will crash it.
- List every dependency. Don't silence the warning; restructure instead. (lint)
- Effects run twice in development. That must be harmless.

## Speed
- Don't add `memo`, `useMemo` or `useCallback` by habit. Add them for a measured problem, or when an effect needs a stable value.
- Load each main area with `lazy`.
- Animate with `transform` and `opacity`, or a canvas. Never with state on every frame.

## Lists, forms and errors
- Keys come from the data, never the array index. (lint)
- Every button has a `type`. (lint)
- Every screen that loads data handles four cases: loading, empty, error and offline.
- Show a change straight away, then undo it with a clear message if saving fails.
- Wrap each wall block in an error boundary, so one failure can't blank the screen.

## Accessibility
- Use real elements: `button` for actions, `a` for links, `label` for fields. No click handlers on `div`. (lint)
- Every control works by keyboard and has a name. Icon-only buttons need `aria-label`.
- Colour is never the only signal. Add a word, label or position.
- Respect Reduce Motion in every animation.

## TypeScript
- No `any`, and no `!` to silence a missing value. Handle the missing case. (lint)
- Treat outside data (Supabase, TfL, Google, storage) as `unknown` until checked.
- Array items may be missing, so handle `undefined`. (types)
- Prefer unions such as `'meldee' | 'jaye' | 'both'` over enums or loose strings.
- Name things in full words. Comment on why, not what.

## Tests
- Test behaviour, especially dates, money, clashing plans and the wall's on/off times.
- Money is stored in whole pence, never decimals. Test that the shares always add up to the total.
- A bug fix comes with a test that failed before it.
