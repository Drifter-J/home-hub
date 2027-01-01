# Before and after

A pull request that changes how the app is drawn shows it in its description, in a `## Before and after` section. It is there so the change can be reviewed in the GitHub phone app, with no laptop.

## When
The section is needed when the pull request changes any of these:
- `src/**/*.tsx`, stories included. Not `*.test.tsx`.
- `src/index.css` and `src/wall/wall.css`.
- A `.ts` file in `src/` that holds class names or draws: `src/phone/styles.ts`, `src/lib/utils.ts` and `src/wall/scenes/`.
- `index.html` and `.storybook/`.
- Any picture in `tests/looks/pictures/`, whatever caused it. A package update can.

Nothing else needs it: other `.ts` files in `src/`, `supabase/`, tests, scripts, CI and guides. A pull request with none of the above has no such section.

## The pictures
- Only CI's pictures, in `tests/looks/pictures/`. Never `tests/looks/pictures-here/`: those are this computer's own.
- A picture is named after its story: `<part>--<story>.png`, such as `button--primary.png`.
- Accept CI's new pictures first, with `npm run accept:looks`, and push them. Then write the section.
- List what changed between the commit the branch grew from and the pull request's pushed head:

```sh
git fetch origin
base=$(git merge-base "origin/$(gh pr view --json baseRefName --jq .baseRefName)" HEAD)
head=$(gh pr view --json headRefOid --jq .headRefOid)
git diff --name-status --no-renames "$base" "$head" -- tests/looks/pictures/
```

- Link each picture at those two commits, in full, never at a branch name. A branch moves on, and the section has to show the same thing after merging.
- The address is `https://raw.githubusercontent.com/<owner>/<repo>/<commit>/tests/looks/pictures/<name>.png`. `gh repo view --json nameWithOwner` gives the first part.

## What a person is asked to look at
The person reviewing should see each thing that changed once, not every screen it is on.
- Look at every changed picture yourself first, and know why each one changed.
- A picture that changed for a reason that isn't the pull request's, such as letters drawn differently, is a fault in the picture test. Find the cause and fix that in a pull request of its own. Don't pass it on to be reviewed.
- Open: one picture for each thing that changed, the one that shows it best, with a few words on what to look for. Most pull requests need one to six.
- Also open: every new or removed picture, and anything you didn't expect or aren't sure of. Those go first, and say so.
- Closed: the rest, in a `<details>` for each change they repeat. Its `<summary>` names the change and how many pictures there are. Leave it out when there are none.
- Never leave a picture out altogether: open and closed together are every picture git lists.

The factory's script can't judge pictures. It opens the first changed one of each part and every new or removed one, and says that nobody has looked at the rest.

## The section
One entry per picture, in the order git lists them within each group:
- `M`, changed: before, then after, on one line.
- `A`, added: the after only, marked "new".
- `D`, deleted: the before only, marked "removed".

```markdown
## Before and after

Pictures from `tests/looks/pictures/`: before at `<base>`, after at `<head>`.

**button--primary**: before, then after. The fill is lighter.

<img alt="button--primary before" width="160" src="https://raw.githubusercontent.com/<owner>/<repo>/<base>/tests/looks/pictures/button--primary.png"> <img alt="button--primary after" width="160" src="https://raw.githubusercontent.com/<owner>/<repo>/<head>/tests/looks/pictures/button--primary.png">

**toast--failed**: new

<img alt="toast--failed" width="160" src="https://raw.githubusercontent.com/<owner>/<repo>/<head>/tests/looks/pictures/toast--failed.png">

**chip--open**: removed

<img alt="chip--open before" width="160" src="https://raw.githubusercontent.com/<owner>/<repo>/<base>/tests/looks/pictures/chip--open.png">

<details>
<summary>The same lighter fill on 12 more pictures</summary>

**button--disabled**: before, then after

<img …> <img …>

</details>

[Storybook for this pull request](<address from CI's comment>)
```

- Keep the blank line after `</summary>`, or GitHub shows the entries as plain text.
- Use `<img>` with `width="160"`, not `![]()` and not a table. A phone picture is 390px wide and a wall picture 1080px: two at 160px sit side by side on a phone, and fall one under the other where they don't fit. A table scrolls sideways instead.
- Give every picture an `alt` that names it and says which side it is.
- Put the section last in the description, above the attribution line.

## No picture changed
The section still appears, with one line saying so and why:
- The change can't be seen, such as a renamed prop.
- A part, a screen or the wall changed in a state that no story shows. Don't leave it at that: add the story, as `tailwind.md` says, and its picture goes in the section as new.

## Keeping it right
- Write the section again after every push that changes a picture, or that amends the commit. The head commit is a new one, and the old links show the old pictures.
- Under the pictures, link the pull request's Storybook. Take the address from CI's comment, the one that starts `## Storybook`. If the comment isn't there yet, leave the link out and add it later. Never make the address up.
- Before finishing, open one before and one after link, and check that each answers with a picture.
