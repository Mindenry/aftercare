# Team workflow

How the AFTERCARE team works in git. The short version: the repository exists
first, `main` stays releasable, and every person ships through their own branch
and pull request.

## The tree

```mermaid
gitGraph
  commit id: "base"
  branch frontier/ux-rebuild
  commit id: "tokens"
  commit id: "operations"
  checkout main
  branch forge/api-cases
  commit id: "sla pause"
  checkout main
  merge frontier/ux-rebuild id: "PR #1"
  merge forge/api-cases id: "PR #4"
  branch vault/schema-v2
  commit id: "indexes"
```

A merge commit keeps the branch visible. Squash and rebase merges are disabled
because they flatten the history into single commits and hide who did what.

## Roles and branch scopes

| Member | Branch prefix | Owns |
| --- | --- | --- |
| ATLAS | `atlas/` | integration, release, cross-cutting fixes |
| NOVA | `nova/` | product brief, research, acceptance criteria |
| ORACLE | `oracle/` | architecture, API contract, code review |
| PIXEL | `pixel/` | design direction, tokens, visual review |
| VAULT | `vault/` | schema, migrations, seed |
| FORGE | `forge/` | API and worker |
| FRONTIER | `frontier/` | Nuxt console, portal, shared UI |
| MOBILE | `mobile/` | technician PWA, offline, service worker |
| SENTINEL | `sentinel/` | test plans, API and E2E suites |
| AEGIS | `aegis/` | threat model, security tests, findings |
| NEXUS | `nexus/` | Docker, CI, backups, operations docs |

`hotfix/`, `chore/` and `docs/` are open prefixes for work that does not belong
to one agent.

## Flow

1. **Repository first.** Create the repo and push the base structure to `main`
   before parallel work starts. Without a shared base, branches diverge on
   scaffolding and every merge conflicts.
2. **Branch per work item.** `git switch -c forge/api-cases` from an up-to-date
   `main`. One branch, one scope.
3. **Commit as you go.** Small commits with a reason. Push the branch early so
   the PR exists and CI runs.
4. **Open the PR.** Fill the template. The `PR guard` workflow checks the branch
   prefix; `CI` runs typecheck, tests, the live API suite and Playwright.
5. **Review.** The author posts the build hash and the commands they ran. The
   reviewer reads the diff, not only the summary, and posts a verdict.
6. **Merge.** `--no-ff` merge into `main` after CI is green and conversations are
   resolved. Delete the head branch.
7. **Deploy from `main`.** Rebuild the images, restart, smoke test. Tag the
   release.

## Merge order and conflicts

ATLAS owns merge order. When two PRs touch the same files, the later branch
merges `main` into itself and resolves the conflict there. The author of the
change resolves it, not the reviewer.

Database migrations travel with their author's branch. VAULT resolves migration
conflicts and re-runs `db:migrate` plus the seed before the merge.

## Required checks

| Check | Why |
| --- | --- |
| `Build, typecheck and test` | compiles every workspace, runs unit and live API tests |
| `E2E (blocking)` | starts MySQL, Redis, S3, the API and the built web app, runs Playwright |
| `PR guard` | branch name follows `<member>/<scope>` |

Branch protection on `main`: pull request required, both CI jobs required, no
force push, no deletion, conversation resolution required. The approval count is
zero while the repository has one GitHub account; agent review still happens and
is recorded as a PR comment. Raise it to one when teammates have their own
accounts.

## Release

1. All target PRs merged, `main` green.
2. `npm run typecheck && npm test` on a clean checkout.
3. `docker compose build` and a stack smoke test at the release commit.
4. Tag `vX.Y.Z`, update `CHANGELOG.md`, publish the release notes.
5. Deploy, then run the demo journey against the deployed build.

## What not to do

- Do not push directly to `main`.
- Do not merge your own unreviewed work.
- Do not mix a refactor with a behaviour change in one PR.
- Do not commit `.env`, credentials, presigned URLs or generated build output.
- Do not leave a branch open after merge.
