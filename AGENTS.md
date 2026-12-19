# Instructions for AI coding agents

Read [CONTRIBUTING.md](CONTRIBUTING.md) before you change code or open a pull request.

## Before you open a pull request

This project only accepts pull requests for approved issues. Check the issue first, for example with `gh issue view <number> --json state,labels,assignees`. All of these must be true:

- The issue is open.
- It has the `planned` label.
- It is assigned to the person you work for.

If one of them is false, do not open a pull request, not even a draft. A bot closes it. Tell the person to [get the change approved](CONTRIBUTING.md#agree-on-the-change-before-implementation) first. They can link a branch in their fork to show the code. Members of the Navidrome team do not need an approved issue.

## Commands

- Use `make` targets, not raw `go` commands. Raw `go` commands do not set the required `netgo,sqlite_fts5` build tags.
  - `make test` runs the Go tests. `make test PKG=./path` runs one package.
  - `make lint`, `make format` and `make build` lint, format and build the code.
- Run `make help` to get the up-to-date list of commands

## Tests

- Write Go tests with Ginkgo/Gomega. Use one test file for each production file.
- A test must fail when the behavior it names breaks. Do not write tests that cannot fail, such as:
  - a test that checks a mock returns what the test told it to return
  - a test that computes the expected value with the same logic as the code under test
  - a test that checks fields or constants it just set
  - a test that only checks the code runs without an error
- Confirm that each new spec fails without the behavior it names. For a bug fix, run it without the fix. For other specs, break the production line it covers. Run only that package (`make test PKG=./path`).
- If the code has no behavior of its own (getters, one-line wrappers, constants), or the only possible test is tautological, do not write the test. Say so.

## Review guidelines

Flag an added or changed spec when no small change to the production code makes it fail. Common causes:

- The fake or fixture skips the path that the spec names. For example, a mock ignores the filter that the spec is about.
- The spec sets up the case but does not assert the behavior in its name.
- The matcher cannot tell the right failure from a wrong one. For example, `ToNot(Succeed())` passes on any error.
- A negative case passes for a different reason. For example, the request uses an ID that does not exist, so the access check never runs.
- The spec is on the "cannot fail" list under Tests.
- Another spec in the same file or table already tests the same case.

Also flag a deleted spec that checks security (auth, tokens, access, library scoping, path boundaries, redaction, quotas) or an end-to-end scenario, unless the exact same case still runs.

## Code comments

- Prefer self-documenting code. Add a comment only to explain *why*, never *what* the code already states.
- Keep each comment to 1 line, 2 at most.
- In a doc comment, the text after the symbol's name must say something the name does not.
- Never put PR or issue history, rejected alternatives, or benchmark numbers in a comment. Put them in the commit message or PR body.

## Do not change without maintainer agreement

- Do not change (Open)Subsonic API routes or behavior. Clients depend on them.
- Add new UI strings only to `ui/src/i18n/en.json`. Do not machine-translate the other languages.

## Commits

- Sign off every commit with `git commit --signoff` (DCO).
- Use the format `<type>(scope): <description>`, as [CONTRIBUTING.md](CONTRIBUTING.md#commit-conventions-and-dco) describes.
- Do not force-push after the PR is open.

## Opening a pull request

- Keep the PR to the agreed scope. Do not add refactors that nobody asked for.
- Write the PR description from [.github/pull_request_template.md](.github/pull_request_template.md). Keep all of its sections. Follow the instructions in the template comment. 
- Never check these two boxes:
  - "I personally read and reviewed the entire diff..."
  - "For code changes, I have the development knowledge..."

  Only the person who submits the PR can make these claims. Leave both boxes unchecked. Tell the person to review the diff and check the boxes themselves.
- Answer the "AI use" question with "Yes".
- Leave every other checklist item unchecked unless you verified it.
- Under "How to Test", list only commands that you really ran, with their real results. Say which checks failed or did not run.
- If the change makes any visible change in the UI, add before and after screenshots or a screen recording under "Screenshots / Demos". If you cannot capture them, ask the person to add them.
- Never make up an issue link or a maintainer agreement. If there is none, ask the person.
- Keep the PR text short.

<!-- nimicoding:managed:agents:start -->
# Nimi Coding Managed Block

- Canonical product authority lives under `.nimi/spec/**` (`*.authority.yaml` or `*.authority.md` only). Keep derived and local verification output under `.nimi/local/**`; it is never product authority.
- Invoke the pinned project-local CLI as `pnpm exec nimicoding` from the repository root (never a global `nimicoding` binary in `PATH`). Routine implementation against settled contracts needs no authority call; query on demand when editing `.nimi/spec/**` or resolving an authority, ownership, static-dependency, or explicit-link question.
- Before editing authority, running authority or code queries, or adding `@nimi-authority` markers, read `.nimi/methodology/authority-authoring.yaml` on demand for full commands, budgets, boundaries, and examples.
- After editing `.nimi/spec/**`, run `pnpm exec nimicoding authority fmt` on each changed file, then `pnpm exec nimicoding authority check .nimi/spec` on the complete canonical root. Refused, missing, or incomplete results supply no usable context; pause only decisions that depend on them.
<!-- nimicoding:managed:agents:end -->

<!-- nimi-app:managed:start -->
## Nimi App development

- For Nimi feasibility, integration, upgrades, Home introductions, verification or release, use the [App lifecycle guide](.agents/skills/nimi-app-lifecycle/SKILL.md) and the relevant scenario. Follow this App's own guides for business tasks.
- Keep the user's scope and decisions. Audits and plans deliver evidence and recommendations. Implement only when authorized. Recheck earlier assumptions if inputs change.
- `nimi.app.yaml` v2 declares intent. `package.json` supplies the version. Preserve the App's Host, product logic, accounts, registry ranges and licenses. Use the public SDK and App Shell for Nimi access.
- **Keep integration non-intrusive and ownership clear**: Nimi Center (`<nimi-shell>`) owns sign-in, PC connection status, transient reconnect notices and model selection. Mount `<nimi-shell>` as an empty sibling (never wrap the App root) and gate Nimi actions on demand with `requireNimiRuntime()`. Do not add persistent Nimi status bars, connection badges or optional-slot nags to App headers, sidebars or onboarding. Unauthenticated usage, draft lifecycle and local/managed storage strategy belong strictly to the App, not Nimi.
- Keep the English Home introduction in `NIMI_APP.md` and translations in `NIMI_APP.<lang>.md` for other languages. Keep App-specific instructions outside this managed block and the lifecycle skill directory.
- Verify the actual user outcome. Report command checks separately and mark relevant unrun paths `NOT-VERIFIED` with their impact.
<!-- nimi-app:managed:end -->
