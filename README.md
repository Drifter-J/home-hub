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

A change to guides or mockups only starts no checks, so there are none to wait for.

### Stacked pull requests

After the bottom pull request is squashed, the next branch still holds its old commits. Move it onto the new `main`:

```sh
git fetch origin
git rebase --onto origin/main <old-parent-branch> <child-branch>
git push --force-with-lease origin <child-branch>
```

Then change that pull request's target to `main` on GitHub before merging it.

## Storybook's link

Every pull request that changes code gets a comment with a link to its Storybook, and `main` has one too. They are Cloudflare previews, behind a sign-in. Setting it up is done once:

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

Setting it up is done once. In Cloudflare, open **Workers & Pages → home-hub-tutorials → Access**. Choose **Protect this Worker behind Access**, then **Previews only**, with a policy that allows only the household's email addresses. The GitHub secrets are the same two as Storybook's.

Until the sign-in is there, CI refuses to publish: only a blank page goes up, and the Tutorials link check fails on `main`.

## How `main` is protected

GitHub doesn't enforce branch rules on private repositories on the free plan, so two things do the job instead:

- **Squash only:** in the repository's **Settings → General → Pull Requests**, only **Allow squash merging** is ticked, with the default message set to the pull request's title and description.
- **No direct pushes:** a pre-push hook refuses any push to `main`. If it isn't working in your copy, run `npm run prepare`.

The hook only works on computers where `npm install` has been run, and it can't stop edits made on GitHub's website. Never bypass it: see the [main branch rules](.claude/rules/main-branch.md).
