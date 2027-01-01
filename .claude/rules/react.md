---
paths:
  - "src/**/*.{ts,tsx}"
---

# React and TypeScript

Rules marked (lint) or (types) are enforced by `npm run check`.

Rules marked (vercel) come from the `vercel-react-best-practices` skill, kept only where they fit a Vite app with no server rendering. Its rule files have the examples.

## Contents
- Components: what a component is for and how to shape it
- State: what to store and where
- Effects: timers, listeners and anything else outside React
- Loading: requests, code splitting and device storage
- Speed: re-renders, animation and hot loops
- Lists, forms and errors
- Accessibility
- TypeScript
- Tests

## Components
- One job per component. Split it when it has two reasons to change, not because it is long.
- Function components with a typed props object. No `React.FC`.
- Never define a component inside another component. It is rebuilt on every render and loses its state and focus. Pass props instead. (lint)
- Prefer passing `children` over adding more on/off props.
- Keep logic out of components: put calculations in plain functions in a `.ts` file and test those. `src/shared/lanes.ts` is the pattern.
- Use `condition ? <Thing /> : null` when the condition could be a number or a string. `count && <Thing />` prints `0`. (vercel)

## State
- Work it out while rendering if you can. Don't store what can be calculated from props or other state.
- Keep state in the lowest component that needs it. Lift it only when two components share it.
- Related values that change together go in one object or a reducer.
- Use the setter's function form when the new value depends on the old one.
- Never change state objects or arrays in place. Use `toSorted`, `toReversed`, `toSpliced` and `with`, not `sort`, `reverse` and `splice`, on anything you were handed. (vercel)
- Server data is not local state. Once Supabase is in, keep it in the data layer and don't copy it into `useState`.
- Give `useState` a function when the first value is costly to make, such as reading storage or building a lookup: `useState(() => readSaved())`. (vercel)
- Values that change often but are never drawn, such as timer ids and pointer positions, go in `useRef`, not state. (vercel)
- Subscribe to the answer, not the raw value: `isNight`, not the time every second. (vercel)
- If only a handler needs a value, read it in the handler. Don't subscribe the whole component to it. (vercel)
- To start a component afresh when its subject changes, give it a `key`. Don't set state in an effect that watches a prop. (vercel)

## Effects
- Effects are only for things outside React: timers, browser events, the network, storage, canvas.
- Not for reacting to a click (use the handler) or for calculating values (do it while rendering).
- Every effect that starts something returns a function that stops it. The wall runs for weeks, so a leak will crash it.
- List every dependency. Don't silence the warning; restructure instead. (lint)
- Effects run twice in development. That must be harmless.
- One effect per job. Two unrelated jobs in one effect both restart when either changes. (vercel)
- Depend on the smallest value that matters: `plan.id`, not `plan`. (vercel)
- When an effect needs the latest handler or prop without restarting, wrap that part in `useEffectEvent`. Never list its result as a dependency. (vercel)
- Setup that must happen once per page load goes in `main.tsx` or behind a module-level guard, not in `useEffect(…, [])`. (vercel)
- Scroll, touch and wheel listeners are `{ passive: true }` unless they call `preventDefault()`. (vercel)
- A window or document listener that many components need is added once and shared, not once per component. (vercel)

## Loading
- To load something once, start the request where it is asked for, such as the click, keep its promise, and read it with `use` inside `Suspense`. Don't fetch in an effect and copy the answer into state. Our own rule in `scripts/lint/` checks this. (lint)
- Never create the promise in the component that reads it: each render could ask again.
- A value kept up to date by a timer or browser events, such as weather, still needs an effect. `useLive` is the pattern.
- Start requests that don't depend on each other together, with `Promise.all`. Don't await them one after another. (vercel)
- Await inside the branch that needs the result, and check what you already know before awaiting anything. (vercel)
- Load each main area with `lazy`, inside its own `Suspense`, so the frame shows before the content.
- A heavy part that is rarely opened is imported when it is opened. Starting the import on focus or pointer down is fine. (vercel)
- Write `import()` paths in full. To choose between modules, look the name up in an object of full imports. Vite can't follow a path built from pieces. (vercel)
- Device storage is reached only through `store.ts`. Keys carry a version, hold only the fields needed, and every read and write is wrapped in `try`, because storage can be full or switched off. (vercel)

## Speed
- Don't add `memo`, `useMemo` or `useCallback` by habit. Add them for a measured problem, or when an effect needs a stable value.
- Never wrap a simple sum or comparison in `useMemo`. The hook costs more than the sum. (vercel)
- When `memo` is justified, default props that are objects, arrays or functions come from a constant outside the component, or the `memo` does nothing. (vercel)
- Animate with `transform` and `opacity`, or a canvas. Never with state on every frame.
- To animate an SVG, animate a `div` around it. (vercel)
- Don't read layout (`offsetWidth`, `getBoundingClientRect`) between style changes. Read first, then write, or switch a class. (vercel)
- An update that can wait, such as filtering a long list while typing, goes in `startTransition` or reads from `useDeferredValue`. (vercel)
- To hide a screen and keep its state and scroll position, use `<Activity>`, not unmounting. (vercel)
- In logic that runs on every tick or over every row: look things up in a `Map` or `Set` built once, find the smallest or largest with a loop instead of sorting, and create each `RegExp` once at the top of the file. (vercel)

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
