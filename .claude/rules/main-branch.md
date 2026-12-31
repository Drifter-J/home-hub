# The main branch

`main` changes only by merging a pull request on GitHub. Never update, force-push, create or delete it directly.

Two things refuse direct pushes, and neither is ever bypassed or weakened:
- **On GitHub:** the ruleset "Require a pull request before merging" refuses pushes, force-pushes and deletion of `main`. Nobody is allowed to bypass it, the owner included.
- **On this computer:** a pre-push hook refuses the push before it leaves.

So:
- Never use `git push --no-verify`.
- Never delete, edit, disable or replace the installed hook, or point `core.hooksPath` somewhere else, to get a push through.
- Never switch off, loosen or delete the ruleset, or add anyone who may bypass it. Only change it when asked, and only to make it stricter.
- Never try to change `main` through the GitHub API, `gh api` or the website's file editor.
- An urgent fix is not an exception. Neither is a small one.

If the hook or GitHub refuses a push, push a branch and open a pull request.

The hook is `scripts/git-hooks/pre-push`. `npm install` copies it into place. After changing it, run `npm run prepare`. Changes to it go through a pull request too, and must not weaken it.
