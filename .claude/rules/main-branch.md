# The main branch

`main` changes only by merging a pull request on GitHub. Never update, force-push, create or delete it directly.

A pre-push hook refuses direct pushes. GitHub doesn't enforce this on our plan, so the hook must never be bypassed:
- Never use `git push --no-verify`.
- Never delete, edit, disable or replace the installed hook, or point `core.hooksPath` somewhere else, to get a push through.
- Never go round it by changing `main` through the GitHub API, `gh api` or the website's file editor.
- An urgent fix is not an exception. Neither is a small one.

If the hook refuses a push, push a branch and open a pull request.

The hook is `scripts/git-hooks/pre-push`. `npm install` copies it into place. After changing it, run `npm run prepare`. Changes to it go through a pull request too, and must not weaken it.
