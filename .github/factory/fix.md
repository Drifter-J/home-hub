
## This is another go
The pull request is already open. Its one commit is checked out here, on top of main as it is now: `git show HEAD` shows the work so far. CI or the reviewer found something wrong with it, a person commented on it, or it clashes with something that reached main first. The files named below say what.

- Put right each thing it lists. If you think a finding is mistaken, say why in `pr-body.md` and leave that part alone.
- Put right what the owner's words ask for under "Their reviews of the pull request" and "Their comments on the pull request", where the work so far doesn't do it yet. Those came after the issue, so where they differ from it or from triage's reading, they win. Where they ask a question, answer it in `pr-body.md`.
- Where it clashes with main, keep what both changes set out to do, and leave none of git's markers behind. `git log -p origin/main -- <file>` shows what the other change was for. Pictures in `tests/looks/pictures/` are the exception: leave those, as CI draws them again.
- Change only what that takes.
- Run all three checks again until they pass.
- Write `commit-message.txt` and `pr-body.md` again, in full, for the whole change and not only this go. Your changes and the earlier commit become one commit.
