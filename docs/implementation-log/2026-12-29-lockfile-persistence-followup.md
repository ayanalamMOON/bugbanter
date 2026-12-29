# Lockfile Persistence Follow-up

- **Date:** 2026-12-29
- **Branch:** `milestone-2a/python-diagnostics-hardening`
- **Related PR:** [#9 - Persist the pnpm lockfile for reproducible workspace installs](https://github.com/ayanalamMOON/bugbanter/pull/9)
- **Scope:** Workspace lockfile persistence and CI dependency-resolution policy

## 1. Objective

Close the reproducibility gap recorded during Milestone 1. The CI workflow previously generated a pnpm lockfile as a temporary artifact and shared it with matrix jobs, but the repository did not contain a committed `pnpm-lock.yaml`. That made each later workflow free to resolve a different dependency graph.

## 2. Implementation completed

- Added a `pnpm-lock.yaml` generated from the current workspace using the repository-pinned pnpm version `12.31.0`.
- The initial lockfile was committed by the CI resolver job to this same-repository pull-request branch. The file is now present at the PR head.
- Changed the resolver policy:
  - If `pnpm-lock.yaml` exists, validate it with `pnpm install --lockfile-only --frozen-lockfile`.
  - If the file is absent, resolve it once with `pnpm install --lockfile-only --no-frozen-lockfile`.
- Added a resolver commit step which runs only for same-repository pull requests. It uses a narrowly scoped `contents: write` permission and pushes the new lockfile to the PR source branch.
- Kept verification matrix jobs read-only. Each job receives the exact resolver artifact and installs it with `pnpm install --frozen-lockfile`.
- Fork pull requests do not receive write permissions or have commits pushed to their source repositories; they continue to consume the same-run artifact.

## 3. Files created or persisted

| File | Purpose |
|---|---|
| `pnpm-lock.yaml` | Committed lockfile covering root and all workspace importers |
| `docs/implementation-log/2026-12-29-lockfile-persistence-followup.md` | This implementation record |

## 4. Files modified

| File | Change |
|---|---|
| `.github/workflows/ci.yml` | Added conditional frozen validation, first-run generation, same-repository PR lockfile commit, and job-scoped contents permissions |
| `README.md` | Documented that same-repository PRs persist the initial lockfile and later checks are frozen |
| `docs/implementation-log/INDEX.md` | Indexed this report |

## 5. Security and workflow boundaries

- Only the resolver job has `contents: write`; matrix verification jobs have `contents: read`.
- Lockfile push is gated on `github.event_name == 'pull_request'` and equality between the PR head repository and the base repository.
- Fork PRs are not pushed to and remain read-only.
- The workflow resolves or validates one lockfile and publishes it as an artifact for all four matrix targets, ensuring that all jobs in one run install identical dependency versions.
- A future dependency-manifest change must update `pnpm-lock.yaml` explicitly; frozen validation intentionally fails rather than silently resolving new versions.

## 6. Validation executed

**GitHub Actions:** [PR #9 CI run #29](https://github.com/ayanalamMOON/bugbanter/actions/runs/52454718444)  
**Commit tested:** `c77f5fb7c74b44351872b90f3de7136ccd3ff4db`  
**Overall conclusion:** `success`

- The resolver found the committed `pnpm-lock.yaml` and passed `pnpm install --lockfile-only --frozen-lockfile`.
- The lockfile artifact was consumed by all matrix jobs.
- Every matrix target passed frozen installation, lint, typecheck, tests and build.

| Matrix target | Frozen install | Lint | Typecheck | Tests | Build |
|---|---|---|---|---|---|
| Node 22 / Ubuntu | Passed | Passed | Passed | Passed | Passed |
| Node 24 / Ubuntu | Passed | Passed | Passed | Passed | Passed |
| Node 22 / Windows | Passed | Passed | Passed | Passed | Passed |
| Node 24 / Windows | Passed | Passed | Passed | Passed | Passed |

The bot-created commit did not chain a new workflow run because GitHub suppresses automatic workflows triggered by its own `GITHUB_TOKEN` push. A repository-authored documentation commit triggered the final PR-head run above. The resulting run validated the committed lockfile, not just a transient resolution.

## 7. Follow-up

- [x] Commit `pnpm-lock.yaml` to the PR branch.
- [x] Validate the committed lock with `--frozen-lockfile`.
- [ ] Merge PR #9 after review.
