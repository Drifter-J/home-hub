# Commits and pull requests

Every commit message and pull request title follows [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/#summary):

```
<type>[optional scope]: <description>

[optional body]

[optional footers]
```

## Type
- `feat`: something new that a person can use
- `fix`: a bug put right
- `docs`: guides, rules and mockups only
- `test`: tests only
- `refactor`: same behaviour, tidier code
- `perf`: same behaviour, faster
- `style`: formatting only, not how the app looks
- `build`: packages, build tools and hosting setup
- `ci`: automatic checks on GitHub
- `chore`: anything else that doesn't change the app

## Scope
Optional. One noun for the part of the app: `phone`, `wall`, `data`, `sync`, `live`, `auth`, `database`, `calendar`, `money`, `todos`, `hosting`. Leave it out when a change covers several.

## Description
- Say what the change does, as an instruction: `fix(sync): stop the queue dropping a newer edit`.
- Start in lower case, with no full stop. Aim for 72 characters or fewer for the whole line.
- Put the reason in the body, after a blank line.

## Breaking changes
Add `!` before the colon, and a `BREAKING CHANGE: <what to do about it>` footer. Here that means a change that needs action before the app works again, such as a migration that older open copies of the app can't handle.

## Pull requests
- One commit per pull request. The title is the same as the commit's first line.
- No numbering in the title. For stacked pull requests, give the order in the description.
