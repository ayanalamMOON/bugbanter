# Milestone 1 Follow-up: CI Corrections and Terminal Observation Mode

- **Date:** 2026-12-29
- **Agent / contributor:** OpenAI coding agent
- **Scope:** Turborepo task graph, shell adapter contract tests, CLI process mode, documentation, CI

## 1. Task and objective

Resolve the failures found by the first GitHub Actions runs, ensure the async-capable adapter contract is used correctly by tests, and make `bugbanter run` capture diagnostics when launched from a normal interactive terminal. Preserve a deliberate opt-in mode for full-screen terminal applications.

## 2. Implementation completed

- Corrected the Turborepo task graph so `typecheck` runs dependency `build` tasks first. Workspace package imports resolve through generated `dist/*.d.ts` files, so typechecking without emitting dependency declarations was invalid.
- Added root `"type": "module"` to align Node's module interpretation with the ESM ESLint flat config and remove the module-type warning.
- Updated shell adapter contract tests to `await` both `detect()` and `parse()`. The shared contract intentionally permits asynchronous implementations, so consumers and tests must treat both operations as promise-capable.
- Changed the process supervisor's default mode to **observed mode**, even when the parent process has a TTY. It pipes stdout/stderr so diagnostics remain observable and forwards stdin to the child.
- Added explicit `bugbanter run --interactive` support for full-screen/TUI programs that require direct terminal inheritance. This mode intentionally bypasses post-process diagnostic capture.
- Added a regression assertion proving the default mode forwards stdin while capturing child stderr.
- Added/updated CLI option tests for the default non-interactive mode and explicit `--interactive`.
- Removed feature-branch push CI triggers. Pull-request updates now run the matrix once; pushes to `main` and manual dispatch remain enabled.

## 3. Files created

| File | Purpose |
|---|---|
| `docs/implementation-log/2026-12-29-ci-and-terminal-mode-followup.md` | This follow-up implementation record |

## 4. Files modified or removed

| File | Change and reason |
|---|---|
| `turbo.json` | Changed typecheck dependency ordering to `^build` so upstream workspace declaration files exist before consumers typecheck |
| `package.json` | Declared root package as ESM to align with ESM-based configuration |
| `packages/adapters/src/shell/command-not-found.test.ts` | Awaited async-capable adapter contract methods |
| `apps/cli/src/terminal/process.ts` | Made observed mode the default, retaining explicit full TTY inheritance for interactive commands |
| `apps/cli/src/commands/run.ts` | Added parsed interactive option and passed it explicitly to process supervision |
| `apps/cli/src/bootstrap.ts` | Added `--interactive` CLI option |
| `apps/cli/src/commands/run.test.ts` | Verified stdin forwarding, stderr capture, and interactive option parsing |
| `README.md` | Documented observed-mode default and full TTY opt-in |
| `.github/workflows/ci.yml` | Avoided duplicate feature-branch push runs while retaining PR, main push, and manual verification |
| `docs/implementation-log/INDEX.md` | Indexed this follow-up |

## 5. Design decisions

- **Dependency builds precede typechecking:** workspace packages use package exports that point to generated declarations. Turbo now makes upstream builds prerequisites of typechecking.
- **Observed mode is the safe default:** automatically inheriting all stdio streams merely because the parent is a TTY disables diagnostic capture in the most common interactive terminal use case. Normal runs therefore preserve capture while forwarding stdin.
- **Full TTY inheritance remains explicit:** terminal UI applications can request `--interactive`; this is a deliberate trade-off because output is no longer intercepted.
- **One PR validation matrix:** feature branch push events were removed from the workflow because the corresponding pull-request update already starts a matrix. This reduces redundant CI work.
- **Lockfile scope:** the resolver job creates one lockfile artifact per workflow run, and every platform/version matrix leg installs that exact artifact with `pnpm install --frozen-lockfile`. The lockfile has not yet been committed to the repository; local installs across different dates are therefore not yet pinned to the same dependency graph.

## 6. Tests added or updated

- Shell adapter tests now await `detect()` and `parse()`, matching the asynchronous public contract.
- CLI process test now sends stdin to a real child, checks the child stdout response, verifies captured stderr, and asserts that the default mode is not interactive.
- CLI option test confirms `interactive` defaults to `false` and can be enabled explicitly.
- Existing real child-process tests continue to cover nonzero exit codes, missing executables, false-positive exit code 127, adapter injection, bounded stderr capture, large output, Unicode/space-containing arguments, abort cancellation, and signal-to-exit-code mapping.

## 7. Validation executed

**GitHub Actions run:** [CI run #6](https://github.com/ayanalamMOON/bugbanter/actions/runs/52446786123)  
**Commit tested:** `e25653df262ef062887a34d3d09f32d57b2b3092)  
**Overall conclusion:** `success`

| Matrix target | Install | Lint | Typecheck | Tests | Build |
|---|---|---|---|---|---|
| Node 22 / Ubuntu | Passed | Passed | Passed | Passed | Passed |
| Node 24 / Ubuntu | Passed | Passed | Passed | Passed | Passed |
| Node 22 / Windows | Passed | Passed | Passed | Passed | Passed |
| Node 24 / Windows | Passed | Passed | Passed | Passed | Passed |

The lockfile resolver step also passed and published the same generated lockfile artifact consumed by all four matrix jobs. No local workstation execution is claimed; these results are from GitHub-hosted runners.

## 8. Manual verification

- Inspected the final workflow run and confirmed all four matrix jobs completed successfully.
- Confirmed the tested commit is the pull request head at the time of the successful run.
- The stdin/stderr process path was exercised by the automated child-process integration test rather than a separate manual terminal session.

## 9. Limitations and unsupported cases

- `pnpm-lock.yaml` is still generated as a run artifact rather than committed. A committed lockfile is required for reproducible local installs and stable dependency resolution across separate CI dates.
- The Windows process-tree implementation uses `taskkill.exe /T /F`; the suite currently verifies cancellation of an active child, not a nested descendant/grandchild process tree.
- POSIX process-group forwarding is implemented, but a dedicated descendant-process integration test remains follow-up work.
- Explicit interactive/TUI mode inherits terminal stdio and intentionally does not analyze the command's output.
- The CLI currently registers the shell adapter by default. Programming-language adapters such as Python and JavaScript/TypeScript remain future milestones.

## 10. Follow-up work

- [ ] Commit the generated `pnpm-lock.yaml` and simplify CI to use the committed lock directly.
- [ ] Add POSIX process-group tests with a spawned grandchild.
- [ ] Add Windows process-tree termination tests with a spawned descendant.
- [ ] Add signal-forwarding integration tests for SIGINT and SIGTERM.
- [ ] Implement the Python diagnostic adapter as the first programming-language integration.
