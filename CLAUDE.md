# Home hub

A shared home app for two people: a phone web app and a view-only wall screen. This codebase is yours: what it's for and how it's built are your call, and you'll keep building on it.

## Commands
- `npm run dev`: local development
- `npm run check`: lint, formatting, tests, build. Run it before calling work finished.
- `npm run test:browser`: runs the flows in `tests/flows/`, which use the app in a browser the way a person would, phone and wall. Data stays in the test browser, and weather and trains are answered by the tests. Run it after changing screens.
- `npm run coverage`: runs the flows, then the unit tests, and counts what the two cover together. It fails below 100% of `src/`. Run it after changing `src/`.
- `npm run test:fuzz`: makes up sequences of things a person does on the phone, does them in a browser, and checks the rules in `tests/fuzz/` after every one. It also makes up households and checks the wall's rules on each as the wall draws it. New sequences and households on every run. A failure prints a seed and the shortest sequence that still fails: `SEED=<seed> npm run test:fuzz` replays it, and `RUNS=<number>` tries more sequences than usual. Run it after changing screens.
- `npm run tutorial`: replays the flows marked `@tutorial` slowly and saves each as a video in `tutorials/`, with one page, `tutorials/tutorials.html`, that plays them all. CI records them on `main`, and on each pull request that changes what a video can show (`src/`, `public/`, `tests/flows/`, `index.html`, the package files or the build's settings; stories and unit tests don't count). Such a pull request gets a comment with a link to its own page of them. One titled `build(deps-dev)` is never recorded.
- `npm run test:sync`: two browsers signed in to the real database with throwaway accounts. Run it after changing `store.ts` or `rows.ts`.
- `npm run test:locks`: proves strangers, role-less accounts and the wall are refused by the real database. Run it after every migration.
- `npm run allow-role -- <email> <mel|jay|wall>`: lets a new account take that role. Make the account in the Supabase dashboard first; it confirms the role once when it signs in.
- `npm run test:looks`: takes a picture of every Storybook story and compares it with the accepted one. CI compares with `tests/looks/pictures/`, and more than 10 pixels' difference in one fails it. On a Mac, letters are drawn slightly differently, so it compares with that computer's own earlier pictures in `tests/looks/pictures-here/` (add `-- --update-snapshots` to renew them). Run it after changing a part or `index.css`.
- `npm run accept:looks`: when CI's Looks job fails on a change you meant, fetches the pictures it drew for this commit. Look at each one, then commit them.
- `npm run explore`: Bombadil presses and types its way round the phone app for ten minutes (`-- 3` for three), checking the rules in `tests/explore/spec.ts` after every step. Data stays in its browser, and weather and trains are sample answers. CI runs it on `main` once a day, and it never blocks publishing.
- `npm run storybook`: every part, phone screen, wall card and design value on a page of its own, at http://localhost:6006
- `npm run build:storybook`: the same as a built site, in `dist-storybook/`
- `npm run format`: fix formatting
- `npm run deploy:google`: publish the two Google Calendar server functions by hand. Only if CI can't: it does this when a change reaches `main`. Apply new migrations first.
- `npm run deploy:quote`: publish the quote of the day server function by hand. Only if CI can't: it does this when a change reaches `main`. Apply new migrations first.
- `npm run deploy:account`: publish the server function that deletes an account by hand. Only if CI can't: it does this when a change reaches `main`. Apply new migrations first.
- `npm run wall`: build and serve the wall on the home Wi-Fi
- `npm run deploy`: run the checks, then publish to Cloudflare by hand. Rarely needed: CI publishes the app when a change to it reaches `main` and every check passes. CI applies new migrations and publishes every server function first; this command does neither. After a publish that changes syncing, run the sync test against the live address: `BASE=https://<address> node tests/browser/sync.mjs`

## Stack
React 19, TypeScript (strict), Vite, Tailwind 4, shadcn/ui (Base UI), Storybook, Vitest, Oxlint, Oxfmt, Supabase (database, sign-in, live updates).

## Where things go
- `src/phone/`: the phone app. `src/wall/`: the wall. Neither imports from the other.
- `src/shared/`: anything both use. `src/shared/data/store.ts` is the only place that knows where data is saved: Supabase, with a copy on the device and a queue for offline changes. Screens change data through `src/phone/actions.ts`.
- `src/shared/live/`: weather and trains from the internet, and the wall's quote of the day from our own server function. Always treat them as possibly missing or out of date.
- `src/components/ui/`: shadcn/ui parts. Add them with `npx shadcn@latest add <name>`.
- `*.stories.tsx`: what a part, a phone screen or the wall looks like in each of its states, for Storybook. It sits beside what it shows. The app never loads one.
- `.storybook/`: Storybook's setup. `home.ts` is the pretend home its screens show: sample plans, to-dos, money, weather, trains and quotes, on a set day, with `given()` to hand them to a story. Stories never reach the database or the internet. CI publishes it to its own Cloudflare Worker, `home-hub-storybook`, behind a sign-in: each pull request gets a comment with its link, except one titled `build(deps-dev)`. `scripts/publish-preview.sh` refuses to publish if the sign-in is missing. Never go round that check.
- `tests/flows/wrangler.jsonc`: the tutorials' own Cloudflare Worker, `home-hub-tutorials`. CI publishes them there, at one address for `main` and one for each recorded pull request, with the same script and the same sign-in check. `tutorial-page.mjs --site` makes the page it publishes, with the videos as separate files because of Cloudflare's 25 MiB limit.
- `src/index.css`: every colour, named by job, and shared design value. People are numbers there: `src/shared/people.ts` says who is who.
- `tests/flows/`: one flow per thing a person does, in `phone/` and `wall/`. `flow.ts` has the shared parts, `live.ts` the sample weather and trains, `account.ts` a pretend online account for flows that need one. Flows find things by their role and name, as a person would, not by class names.
- `tests/fuzz/`: the random-tap test. `fuzz.ts` has what every project shares: the seed, the search for the shortest failing sequence and its report. `phone/actions.ts` has everything a person can do, `phone/model.ts` what should be saved after it, and `phone/rules.ts` what must then be true. `wall/households.ts` makes up homes for the wall, `wall/open.ts` draws them and `wall/rules.ts` has the wall's rules. It has its own `playwright.fuzz.config.ts`, so it is no part of the flows, the coverage or the tutorials.
- `tests/looks/`: the picture test, and the accepted pictures. Stories are found by themselves. A picture is a phone's width, unless its story is tagged `wall` (the whole wall, 1080 × 1920) or `wall-part` (one of its cards).
- `tests/explore/`: the explorer. `spec.ts` has its rules and what it may do, `live-server.mjs` its sample weather and trains, and `run.mjs` builds and serves the app for it. It runs daily on `main` and never blocks publishing. Each real finding gets a fix and a test that repeats it.
- `scripts/lint/`: our own Oxlint rules and their tests. Oxlint's support for them is in alpha, so check them when updating it.
- `tests/units/`: pretend services for the unit tests, and made-up data for the rules in `*.property.test.ts`. `tests/coverage/`: adds what the flows ran to the unit tests' coverage.
- `supabase/functions/`: the Google Calendar sync and the quote of the day, which run on Supabase's servers. `_shared/events.ts` turns events into plans, `_shared/sync.ts` decides what to send and save, `_shared/quote.ts` holds the quote's rules. All three are plain and tested; only `database.ts`, `google.ts` and each function's `index.ts` touch the network.
- `design/`: approved mockups, kept only on our own computers: git ignores them, so CI, the factory and a new worktree don't have them. Never commit them. Where they are there, match them. Where they aren't, go by `.claude/rules/tailwind.md` and the accepted pictures in `tests/looks/pictures/`. `design/refresh.html` is the main one for how screens look, with the component tiers. `design/todos.html` is the one for To-dos. `design/user-flows.html` is the one for which flows exist. `design/dotted-scenes.html` is the one for the wall's dotted scenes. They are references, not code to copy.

## Database
- Every change to tables or rules is a new file in `supabase/migrations/`. CI applies it when it reaches `main`, before publishing the app, so the app that is already open must still work with it. By hand, only if CI can't: `npx supabase db push --remote --yes`. Never edit one that has been applied.
- New tables are closed until a migration grants access and adds row rules. Then add checks for them to `tests/security/locks.mjs`.
- Money is not in live updates: Supabase can't apply row rules to deleted rows, so their ids would reach the wall. Phones get Money when they load or come to the front. Keep it out.
- An entry with no `group_id` belongs to Home, and one with no `currency` is in pounds. Home has no row in `groups`. `groups` follows Money's rules: never on the wall, never in live updates.
- Amounts are whole numbers of the currency's smallest unit, so yen and won have no pence. Currencies are never added together or converted.
- The database, the server functions and the accounts' roles call the two people `meldee` and `jaye`; everywhere else they are `mel` and `jay`. `storedName` in `src/shared/people.ts` is the translation, and only `src/shared/data/` uses it. Copies saved on phones may hold either, so reading takes both.
- An account can only take the role set as `home_role` in its app metadata, and each role is held by one account. Test accounts are added as members with `test: true`, which is how they can share a role with the real household.
- `supabase/config.jsonc` lists only the settings we manage. Preview with `npx supabase config diff` before `config push`.
- Supabase commands that take typed input hang here. Add `</dev/null`, and write migration files directly.
- The secret key is fetched by the tests at run time. It is never written to a file.

## Google Calendar
- One Google account, with both calendars shared to it, is connected. Its sign-in is in Supabase Vault. Phones and the wall never see it, or any calendar address except in the calendar picker.
- A plan for both is one event with an invitation. Its two copies are one plan: tentative until accepted.
- The `tentative` and `google` columns of `plans` belong to the sync. A database trigger ignores them from phones.
- Private events are saved as "Busy". Never store or log their names.
- The functions are published without Supabase's own sign-in check, so each request is checked in the function. Keep test accounts refused.

## Your data
- Export is a JSON file made on the phone, by `src/phone/myData.ts`: your own to-dos and plans, and everything shared. Never the other person's own. Anything new the hub holds about a person is added to it.
- Deleting is decided in one place, `delete_account` in the database, all at once or not at all. Your sign-in and your own to-dos and plans go. Shared money, plans for both and the shopping list stay for the other person. When the last person leaves, everything goes, the wall's account included. A new table says there what happens to it.
- It disconnects Google but keeps the other person's plans in the hub, unlike Disconnect in Settings.
- The caller sends what the person was told (`everything`), and the server stops if that is no longer true.
- The `account` function deletes only the account that asks. For a test account it removes nothing of the household's. Keep it so: a test account plays a real person's role.
- Published without Supabase's own sign-in check, like the others, and checked in the function.

## Quote of the day
- The `quote` function gives the wall one quote a day from API Ninjas, kept in `daily_quote` by London date. Only the function can use that table.
- Their free plan: one quote a call, 100 calls an hour, 3,000 a month, and no commercial use. A request asks them at most 5 times, and a failed call stops at once.
- Ask for one category per request: with several, they only send quotes that are in all of them.
- They can't filter by length, so the function asks again until a quote is 110 characters or fewer. If none is, it answers 502 and saves nothing.
- The key is the function secret `API_NINJAS_KEY`. Never log it, or what they send back.
- Wherever the quote is shown, show the credit "Quotes by API Ninjas" with it.
- Only the wall shows it, as a card under the trains. The phone app never loads it.
- The wall asks the function when it starts showing, and again a minute after midnight in London. Once it has the day's quote it doesn't ask again that day, even if it sleeps and wakes. A normal day costs one request.
- After a request fails, the wall waits 30 minutes before the next. Every failed request can spend up to 5 of the calls above, so never shorten that wait.
- With no quote for today, the card is left out and the calendar takes the room. Yesterday's quote is never shown.
- The wall reaches the function only through `askQuote` in `store.ts`; `src/shared/live/quote.ts` checks the answer and holds the timing rules.
- Published without Supabase's own sign-in check, like the Google functions, and checked in the function: any household role, the wall and test accounts included. Strangers and accounts with no role are refused.

## Factory
- Put the `factory` label on an issue and GitHub builds it with nobody watching. One model settles what the issue means. Another builds it and opens a draft pull request. Once CI passes, a third, which saw none of the building, reviews it. `.github/workflows/factory-*.yml` run it, with the prompts and scripts in `.github/factory/`.
- The label counts from the repository's owner, or anyone the owner gave write access. Nobody else can start it. The models read only what the owner and the people given access to the repository wrote: a title alone is enough. For anybody else's issue, say what is wanted in a comment.
- It merges the pull request itself once CI and the review pass, changed pictures included. `hold` on the issue stops that: it asks for the owner's review, and merges once the owner or anyone with write access approves.
- It answers every comment from those people, on the issue or its pull request, and every review that doesn't approve: the builder has another go, as one of its five, and nothing merges before that. While it has `needs-human` the words wait until the label comes off. Once it has answered a review that asked for changes, or a comment on a line, it asks that person to look again, and merges when they approve or resolve it.
- Merging leaves the issue open. Once CI has published the change from `main`, it comments on the issue to say it is live, then closes it. While `main` fails its checks or can't publish, the issue stays open. A change to guides alone has nothing to publish, so its issue is closed within two hours. The issues it opens itself close on merging. Reopening an issue starts it again.
- Each time CI finishes on `main` it looks at that run, and twice a day at the newest one in case it missed any. If Lint, Build, Flows, Fuzz, Looks, Coverage or Tutorials failed there, it opens an issue itself with the end of the log, and builds the fix like any other. One open issue per failed job: it opens no second one while the first is open. A failed publish is left to a person.
- CI draws a picture that differs once more before Looks fails. If the second one matches, Looks passes and the app is published. On `main` the factory then opens an issue to find out why that picture varies.
- When its reviewer finds a repair in a pull request that belongs in one of its own, such as to a test that fails by chance, the factory opens an issue for the repair and builds it. It opens one at most for each pull request, and none from a pull request for an issue it opened itself.
- `in-progress` means it is working on the issue. It puts the label on and takes it off itself, and never decides anything by it.
- `needs-human` means it has stopped and mentioned the owner. Either of those people can take the label off the issue to let it carry on.
- It never stops to ask a question. Where an issue is unclear it takes the most sensible reading, and where one clashes with a rule here the rule wins. It writes what it assumed at the top of the pull request.
- It stops for a person only when the work can't be done without a database migration or anything else under `supabase/`, a secret or an account setting, a new package, or a change under `scripts/`, `.github/` or `.claude/`, to this file, or to a `wrangler.jsonc`, `.npmrc`, `.gitignore` or `.env` file. It also stops after five failed goes at putting right what CI or the review found.
- When only Looks fails, it adds CI's new pictures to the commit and shows them in the description. The reviewer looks at them before it merges.
- It builds every labelled issue at once, with no limit on how many or how many a day. When one clashes with another that merged first, the builder puts its work on top of the new `main` and settles it, as one of its five goes. An hourly sweep picks up any whose run was lost.
- When Looks fails, it adds CI's new pictures to the commit and shows them in the description. If other checks failed too, it does that once, before it puts them right. The reviewer looks at them before it merges.
- One issue at a time, and five builds a day. An hourly sweep starts whatever had to wait.
- The factory's GitHub App can't change workflows. Keep it that way: a person changes the factory.

## Always
- The wall never shows Money, and never loads phone code.
- Orange (`delay`) and red (`stop`) are for trains only. The one other red is `failed`, the mark on a toast for something that didn't happen. Pink is Mel, cyan is Jay, purple is both.
- `main` changes only by merging a pull request. Never push to it, and never bypass the pre-push hook (`--no-verify` included).
- No secrets in the code or in git. Anything starting `VITE_` is public in the browser.
- No real names of accounts, emails, addresses or bank data in samples, tests or logs.
- Ask before adding a dependency. Say what it saves and what it costs in size.
- Keep every package, React included, on its latest stable version. Run `npm outdated` at the start of each step and update before building, then run the checks. No beta or canary versions.
- Words on screen are plain British English. Times are 24-hour. Weeks start on Monday.
- Each behaviour is tested once. What a person can do is a flow; what they can't cause on demand, such as a refused save or a lost connection, is a unit test. Never repeat one in the other to raise coverage.
- A change to what a screen does changes its flow in `tests/flows/` in the same commit. A new thing a person can do gets a flow, written in `step`s whose title and description make sense on a tutorial card.
- A `*.property.test.ts` file holds rules that must hold whatever the data, such as shares adding up to the cost. fast-check tries each rule with made-up cases, new ones on every run of `npm test`. `tests/units/madeUp.ts` makes the cases.
- When a rule fails, it prints a seed and the smallest case that breaks it. `SEED=<seed> npm test -- <file>` replays it. Add `RUNS=<number>` to try more cases than usual.
- The random-tap test checks what must be true whatever was tapped, so its rules are not a repeat of a flow. A new thing a person can do gets an action in `tests/fuzz/phone/actions.ts` as well as its flow. A bug it finds is fixed with one ordinary test that repeats it, and is never hidden by weakening a rule.
- A bug found this way gets a fix and one ordinary test that repeats it. A rule that turns out to be wrong is corrected, never skipped.

## Rules
More rules are in `.claude/rules/`. Read the one that covers what you are changing.
- `react.md`: components, state, effects, loading, speed, accessibility, TypeScript and tests. Applies to `src/**/*.{ts,tsx}`.
- `tailwind.md`: colour, class names, phone layout and the wall's fixed-size CSS. Applies to `src/**/*.{tsx,css}`.
- `commits.md`: commit messages and pull request titles. Applies everywhere.
- `before-after.md`: the before and after pictures in a pull request's description when it changes how the app is drawn. Applies everywhere.
- `main-branch.md`: how `main` is protected, by a ruleset on GitHub and a pre-push hook, and why neither is ever bypassed. Applies everywhere.
