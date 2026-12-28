---
paths:
  - "src/**/*.{tsx,css}"
---

# Tailwind and styling

Rules marked (test) are enforced by `src/shared/designRules.test.ts`.

## Colour
- Every colour lives in `src/index.css` and is used by its role: `bg-background`, `text-muted-foreground`, `bg-jaye`. No colour codes anywhere else. (test)
- Don't use Tailwind's own colours, such as `bg-red-500`. (test)
- Need a new colour? Add it to `index.css` with a role name, not a colour name.
- `delay` and `stop` are for trains only. `festive` is for themes only.
- The app is always dark, so don't write `dark:` variants.

## Classes
- Write whole class names. Tailwind can't see names built from pieces, such as `p-${size}`. For a fixed choice, look it up in an object of full names. (test)
- Values only known while running, such as a plan's position, go in `style`.
- Join and override classes with `cn()`, imported from `@/lib/utils`.
- Use `cva` when a part has named variants.
- Repeated markup becomes a component. Don't use `@apply` to invent new class names.
- Prefer `gap` on the parent over margins on the children.
- Use the standard spacing and text sizes. An exact value like `w-[37px]` needs a good reason.
- Prettier sorts the classes. Don't order them by hand.

## Phones
- Design for a 390px-wide iPhone first. Nothing scrolls sideways.
- Things you tap are at least 44px (`min-h-11`), with space between them.
- Text you type into is at least 16px (`text-base`), or the iPhone zooms in.
- Keep clear of the notch and home bar with `env(safe-area-inset-*)`.
- Use `min-h-dvh`, not `h-screen`.
- Never rely on hover. Style `focus-visible` and `active` too.

## The wall
- It is drawn at a fixed 1080 × 1920 and scaled to fit, so its layout uses plain CSS in pixels in `src/wall/wall.css`. This is the one exception to using Tailwind.
- It still takes every colour from `index.css`.
- No shadcn/ui parts on the wall.
- No text smaller than 17px at full size.

## shadcn/ui
- Restyle through the colours in `index.css` first, then with variants. Avoid one-off overrides where a part is used.
- Files in `src/components/ui/` are ours to edit, but keep edits small and commented so updates stay easy.
- Check here for an existing part before building one.
