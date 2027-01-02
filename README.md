# Home hub

A shared home app for two people: a phone web app and a view-only wall screen.

## Set up

1. Run `npm install`. It also installs the hook that protects `main`.
2. Copy `.env.example` to `.env` and fill in the values.
3. Run `npm run dev`.

The other commands, and how the code is laid out, are in [CLAUDE.md](CLAUDE.md).

## Making a change

`main` changes only by merging a pull request, and every pull request is squashed into one commit.

1. Start a branch from the latest `main`:

   ```sh
   git fetch origin
   git switch --no-track -c fix/short-name origin/main
   ```

2. Make the change, run `npm run check`, then commit.
3. Push the branch and open a pull request:

   ```sh
   git push -u origin HEAD
   gh pr create
   ```

4. Once the checks pass, choose **Squash and merge** on GitHub. The pull request's title and description become the commit message on `main`, so write the title to the [commit rules](.claude/rules/commits.md).

A change to only guides, mockups or files in `.github/` gets five stand-in checks from `ci-guides.yml`, which pass at once. Changing `ci.yml` or `ci-guides.yml` itself runs the real ones.

### Stacked pull requests

After the bottom pull request is squashed, the next branch still holds its old commits. Move it onto the new `main`:

```sh
git fetch origin
git rebase --onto origin/main <old-parent-branch> <child-branch>
git push --force-with-lease origin <child-branch>
```

Then change that pull request's target to `main` on GitHub before merging it.

## Publishing the app

Merging a pull request applies any new migrations to the real database, publishes the server functions to Supabase, then publishes the app to Cloudflare, once every check on `main` has passed. There is nothing to run.

- It publishes the app only when the built app, or its Cloudflare setup in `wrangler.jsonc`, differs from the live one. A change to tests, stories, CI, scripts, migrations or the server functions leaves the live app alone, and so does one to guides or mockups, which starts no checks at all.
- If a check, a migration or publishing a server function fails on `main`, the live app stays as it was.
- To go back to an older version, open that commit's CI run on `main` and choose **Re-run all jobs**. The app goes back, and so do the server functions if that commit's CI published them. The database keeps its newer migrations.
- Migrations go on before the new app is published, so the app that is already open must still work with them. Put one that would break it in a later pull request of its own, and merge that once the new app is published and open everywhere.
- Server functions go out before the new app too, so they must still work with the app that is already open. CI doesn't run `npm run test:locks`: run it yourself after a change to who a function lets in.
- `npm run deploy` still publishes from this computer, if CI can't.

Setting it up is done once. The Cloudflare secrets are the same two as Storybook's, below. The build also needs to know the database, from the same two public values as `.env`:

```sh
gh variable set VITE_SUPABASE_URL
gh variable set VITE_SUPABASE_KEY
```

Without them, CI refuses to publish: the app would build, but save nothing online.

To apply migrations and publish the server functions, CI needs a Supabase access token. If its permissions are limited, it also needs `edge_functions_write`. Make one in the Supabase dashboard under **Account → Access Tokens**, then save it as a GitHub secret:

```sh
gh secret set SUPABASE_ACCESS_TOKEN
```

Without it, CI applies no migrations and publishes neither the server functions nor the app.

## Storybook's link

Every pull request that changes code gets a comment with a link to its Storybook, and `main` has one too. They are Cloudflare previews, behind a sign-in. A pull request titled `build(deps-dev)`, which updates a package that isn't in the app, gets no link. Setting it up is done once:

1. In Cloudflare, open **Workers & Pages → home-hub-storybook → Access**. Choose **Protect this Worker behind Access**, then **Previews only**, with a policy that allows only the household's email addresses.
2. Create an API token with one permission, **Account → Workers Scripts → Edit**, for this account only.
3. Save the token and the account's ID as GitHub secrets. Each command asks for the value, so it isn't kept in your shell's history:

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN
   gh secret set CLOUDFLARE_ACCOUNT_ID
   ```

Until the sign-in is there, CI refuses to publish: only a blank page goes up, and the Storybook link check fails.

## The tutorials' link

**[Watch the tutorials](https://main-home-hub-tutorials.dev-jaye-p.workers.dev)**: one page that plays a video of each thing the app does. CI records them again each time code reaches `main`, and publishes them at that same address, behind a sign-in. It shows a blank page until the first run on `main` that has the sign-in.

A pull request that changes what a video can show is recorded too, and gets a comment with a link to its own page, behind the same sign-in. One that changes only stories, unit tests, the database's files or the guides is not, and neither is one titled `build(deps-dev)`: recording takes about nine minutes, three times as long as the slowest other check.

Setting it up is done once. In Cloudflare, open **Workers & Pages → home-hub-tutorials → Access**. Choose **Protect this Worker behind Access**, then **Previews only**, with a policy that allows only the household's email addresses. The GitHub secrets are the same two as Storybook's.

Until the sign-in is there, CI refuses to publish: only a blank page goes up, and the Tutorials link check fails.

## The factory

Put the `factory` label on an issue and GitHub builds it, reviews it and merges it, which publishes the app, with nobody watching. Add `hold` as well and it waits for your approval before it merges. [CLAUDE.md](CLAUDE.md) says what it does and what it stops for. The workflows are `.github/workflows/factory-*.yml`, and their prompts and scripts are in `.github/factory/`.

It tells you things the way GitHub always does: it asks for your review when a pull request with `hold` is ready, mentions you when it stops, and comments on the issue and closes it once the change is live and you can try it. Turn on notifications in the GitHub phone app to get both away from your desk.

Setting it up is done once:

1. Make a GitHub App for the factory, and install it on this repository only. It is what pushes, comments and merges. GitHub starts no checks for a push made with a workflow's own token, and starts them for an App's. Give it these repository permissions and no others:
   - Read and write: **Contents**, **Pull requests**, **Issues**, **Commit statuses**.
   - Read only: **Checks**, **Actions**, **Metadata**.
   - Not **Workflows**. Without it GitHub refuses any push of the factory's that changes a workflow.
2. Save the App's ID and its name as it appears in its address, and a private key made on the App's page:

   ```sh
   gh variable set FACTORY_APP_ID
   gh variable set FACTORY_APP_SLUG
   gh secret set FACTORY_APP_PRIVATE_KEY < the-key-file.pem
   ```

3. Save a token for your Claude subscription. `claude setup-token` makes one. The factory then uses the same allowance as your own Claude Code, so a busy day here leaves less for you. When it runs out, whatever is being built stops with `needs-human`: take that label off once there is allowance again.

   ```sh
   claude setup-token
   gh secret set CLAUDE_CODE_OAUTH_TOKEN
   ```

4. Make the four labels:

   ```sh
   gh label create factory --description "Start the factory on this issue"
   gh label create hold --description "The factory waits for a person to approve before it merges this"
   gh label create in-progress --description "The factory is working on this"
   gh label create needs-human --description "The factory stopped and is waiting for a person"
   ```

5. In the ruleset for `main`, require the status checks `Lint`, `Build`, `Flows`, `Looks` and `Coverage`. Then GitHub itself refuses to merge while one is failing, whoever asks. A change that CI has nothing to check in still gets them, from `ci-guides.yml`.

Until the first three are there, every factory job fails at once and says what is missing.

Three things to know:

- Only the repository's owner and people given write access can start it, or let it carry on, and it reads nobody else's words. The repository is public, so issues and comments from other people are never shown to a model.
- A run uses the Claude subscription's allowance, not money. Each step leaves what it would have cost on the API in a comment, as a measure of its size. Every labelled issue is built at once, and nothing limits how many a day: each can use one build, five more goes and a review of each. Label fewer at a time to leave more for yourself.
- It opens an issue of its own, and builds the fix, when CI fails on `main`, when a picture there varies from run to run, and when its reviewer finds a repair that belongs in a pull request of its own. To have it look now, run **Factory main** under **Actions**: leave the box empty for the newest run, or give a failed run's number.
- To stop it, take the `factory` label off the issue. To stop everything, turn off the Factory workflows under **Actions**.

## How `main` is protected

Three things do the job:

- **A ruleset on GitHub:** in **Settings → Rules → Rulesets**, "Require a pull request before merging" covers `main`. It refuses direct pushes, force-pushes and deleting the branch, and nobody may bypass it. It names no required checks yet, so a pull request can be merged while its checks are failing.
- **Squash only:** in **Settings → General → Pull Requests**, only **Allow squash merging** is ticked, with the default message set to the pull request's title and description.
- **A pre-push hook:** it refuses any push to `main` before it leaves your computer. If it isn't working in your copy, run `npm run prepare`.

The hook only works on computers where `npm install` has been run. The ruleset works everywhere, GitHub's website included. Never bypass either: see the [main branch rules](.claude/rules/main-branch.md).
