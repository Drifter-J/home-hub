
## This is another go
The pull request is already open. Its one commit is checked out here, on top of main as it is now: `git show HEAD` shows the work so far. CI or the reviewer found something wrong with it, or it clashes with something that reached main first. The file named below says what.

- Put right each thing it lists. If you think a finding is mistaken, say why in `pr-body.md` and leave that part alone.
- Where it clashes with main, keep what both changes set out to do, and leave none of git's markers behind. `git log -p origin/main -- <file>` shows what the other change was for. Pictures in `tests/looks/pictures/` are the exception: leave those, as CI draws them again.
- Change only what that takes.
- Run all three checks again until they pass.
- Write `commit-message.txt` and `pr-body.md` again, in full, for the whole change and not only this go. Your changes and the earlier commit become one commit.
