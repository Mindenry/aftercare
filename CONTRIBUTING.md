# Contributing

This repository is built by a small agent team. The rules below keep the history
readable and the main branch releasable.

## Branch model

`main` is protected. Nothing lands on it except through a pull request with green CI.

Create one branch per piece of work, from an up-to-date `main`:

```sh
git switch main
git pull --ff-only
git switch -c forge/case-sla-pause
```

Branch names use `<member>/<scope>` in lower case:

- `forge/api-cases`, `forge/inventory-ledger`
- `frontier/ux-rebuild`, `frontier/portal-mobile`
- `vault/schema-v2`
- `pixel/design-v3`
- `sentinel/e2e-inbox`, `aegis/auth-review`, `nexus/ci-cache`
- `hotfix/<topic>` for production fixes, `chore/<topic>` for housekeeping

The `PR guard` workflow rejects other prefixes.

## Commit messages

Use the conventional prefix and say why, not only what:

```
feat(web): rebuild the case page around the record spine
fix(api): reject a foreign upload intent before insert
test(e2e): wait for hydration before filtering the inbox
docs(api): document the export job lifecycle
```

One logical change per commit. Do not mix formatting with behaviour.

## Pull requests

Open the PR as soon as the branch has something reviewable. Fill the template:
what changed, why, how to verify, risk, checklist.

Every PR must have:

- green `Build, typecheck and test`
- green `E2E (blocking)`
- resolved conversations
- a reviewer sign-off recorded in the PR (see the review matrix)
- no secrets, no lockfile churn, no unrelated files

Keep the branch short-lived. If `main` moved, merge it into the branch and resolve
conflicts in the branch that owns the change.

## Review matrix

| Area | Required reviewer |
| --- | --- |
| Architecture, API contract, cross-cutting code | ORACLE |
| Auth, sessions, CSRF, permissions, file access, user input | AEGIS |
| QA evidence, test changes | SENTINEL |
| Visual design and interaction | PIXEL |
| Database schema and migrations | VAULT plus ORACLE |
| Infrastructure, CI, containers | NEXUS |
| Release readiness | ATLAS |

The author never approves their own work. Agent reviews are recorded as a PR
comment with the verdict and the build hash that was tested.

## Merge policy

Use a merge commit (`--no-ff`) so the branch stays visible in the graph. Squash
and rebase merges are disabled on purpose: the owner asked for a history that
reads as a real tree.

Delete the head branch after merge. Tag releases on `main` (`v0.1.0`, `v0.2.0`).

## Local checks before pushing

```sh
npm run typecheck
npm run test -w @aftercare/db
npm run test -w @aftercare/web
npm run test -w @aftercare/api   # needs the API on NODE_ENV=test
npx playwright test
```

A test that did not run is not a pass. Put the command and the result in the PR.

## Secrets

Never commit `.env`, tokens, keys or presigned URLs. Use `.env.example` for
documented defaults. Rotate anything that leaks.
