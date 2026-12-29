# Home hub

A shared home app for two people: a phone web app and a view-only wall screen.

## Commands
- `npm run dev`: local development
- `npm run check`: lint, formatting, tests, build. Run it before calling work finished.
- `npm run format`: fix formatting
- `npm run wall`: build and serve the wall on the home Wi-Fi

## Stack
React 19, TypeScript (strict), Vite, Tailwind 4, shadcn/ui (Base UI), Vitest, Oxlint, Oxfmt. Supabase comes with step 2.

## Where things go
- `src/phone/`: the phone app. `src/wall/`: the wall. Neither imports from the other.
- `src/shared/`: anything both use.
- `src/components/ui/`: shadcn/ui parts. Add them with `npx shadcn@latest add <name>`.
- `src/index.css`: every colour and shared design value.
- `design/`: approved mockups. Match them. `design/user-flows.html` is the main one. They are references, not code to copy.

## Always
- The wall never shows Money, and never loads phone code.
- Orange (`delay`) and red (`stop`) are for trains only. Pink is Meldee, cyan is Jaye, purple is both.
- No secrets in the code or in git. Anything starting `VITE_` is public in the browser.
- No real names of accounts, emails, addresses or bank data in samples, tests or logs.
- Ask before adding a dependency. Say what it saves and what it costs in size.
- Words on screen are plain British English. Times are 24-hour. Weeks start on Monday.

Rules for React and Tailwind are in `.claude/rules/`.
