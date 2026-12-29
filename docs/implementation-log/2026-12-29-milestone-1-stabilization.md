# Milestone 1: Stabilize the Existing Implementation

- **Date:** 2026-12-29
- **Agent / contributor:** OpenAI coding agent
- **Scope:** Workspace foundation, shared adapter contracts, CLI process supervision, shell adapter, automated checks

## 1. Task and objective

Stabilize the existing BugBanter implementation before adding additional programming-language adapters. The task covers adapter-contract consistency, process lifecycle and stream handling, workspace build/lint/typecheck/test configuration, and continuous integration.

## 2. Implementation completed

### Shared adapter contract

- Added the workspace package `@bugbanter/adapter-contract` as the single source of truth for `AdapterInput`, `AdapterContext`, and `DiagnosticAdapterContract`.
- The contract supports synchronous or asynchronous `detect()` and `parse()` operations.
- Added an explicit `truncated` signal so adapters can distinguish complete output from bounded captures.
- Updated `@bugbanter/core` to consume the shared contract and await asynchronous adapter detection.
- Updated `@bugbanter/adapters` to re-export the shared contract rather than define a second copy.
- Added contract tests and a core pipeline test proving asynchronous detection and truncation context are exercised.

### Process supervisor and CLI

- Reworked `runSupervisedProcess` to use stream `pipe()` for stdout/stderr forwarding, allowing Node's stream backpressure mechanism to pause the child output when the destination is slow.
- Retained bounded stderr capture and exposed the truncation flag in the process result.
- Added stdin stream error handling and explicitly ignored the expected `EPIPE` case when a child stops reading input early.
- Added optional `AbortSignal` cancellation.
- Non-interactive POSIX children now run in their own process group; SIGINT/SIGTERM forwarding targets the process group to avoid leaving ordinary descendants behind.
- Windows termination uses `taskkill.exe /PID <pid> /T /F` to terminate a process tree, with a direct-child fallback if taskkill cannot be started.
- Interactive TTY invocations inherit the terminal rather than forcing stdin/stdout/stderr through pipes. Interactive output is intentionally not captured for post-process diagnostic parsing.
- Added signal-to-shell-exit-code mapping using Node's platform signal constants.
- Added `RunCommandOptions.adapters` so callers can supply adapters to the actual CLI execution path. The default remains the built-in shell command-not-found adapter.
- Pipeline adapter errors are now surfaced as BugBanter warnings instead of being silently discarded.
- Removed the unsafe rule that treated any child exit code 127 as command-not-found. A command that starts successfully and deliberately returns 127 is no longer misclassified. Direct executable-spawn `ENOENT` remains explicitly recognized.
- Added regression coverage for custom adapter composition, exit-code-127 false positives, bounded capture, large output, stdin forwarding, Unicode/space-containing arguments, abort cancellation, and signal exit codes.

### Workspace and CI

- Added root ESLint configuration and pinned development dependency ranges for ESLint, TypeScript ESLint, globals, and Node.js type declarations.
- Changed root `pnpm lint` to execute ESLint rather than treating TypeScript typechecking as linting.
- Updated workspace lint commands to use ESLint.
- Corrected the rules package TypeScript root/include paths because its source tree is arranged under `engine/`, `builtin/`, and `schemas/`, not `src/`.
- Removed build/test/typecheck scripts from the data-only templates and shell-integration packages until they contain actual TypeScript source. This avoids no-input TypeScript build failures and avoids pretending unimplemented packages are built.
- Removed the unused native `better-sqlite3` dependency from the not-yet-implemented storage package; it should be added with the actual storage implementation rather than imposed on every installation now.
- Added GitHub Actions CI for Node.js 22 and 24 on Ubuntu and Windows. The workflow resolves a single pnpm lockfile artifact, then downloads and installs that exact lockfile with `pnpm install --frozen-lockfile` in each verification job before running lint, typecheck, tests, and build.
- Updated the README to describe the new process semantics and the removal of arbitrary exit-code-127 classification.

## 3. Files created

| File | Purpose |
|---|---|
| `packages/adapter-contract/package.json` | Shared adapter contract workspace package metadata |
| `packages/adapter-contract/tsconfig.json` | TypeScript build configuration |
| `packages/adapter-contract/src/index.ts` | Canonical adapter input, context, and contract types |
| `packages/adapter-contract/src/index.test.ts` | Async contract test |
| `.github/workflows/ci.yml` | Linux/Windows and Node 22/24 CI workflow |
| `.github/dependabot.yml` | Monthly npm/pnpm dependency update configuration |
| `docs/implementation-log/2026-12-29-milestone-1-stabilization.md` | This implementation record |

## 4. Files modified or removed

| File | Change and reason |
|---|---|
| `package.json` | Added Node typings and ESLint tooling; made root lint real; added aggregate check command |
| `eslint.config.js` | Replaced empty scaffold with ESLint flat configuration for JavaScript and TypeScript |
| `tsconfig.json` | Excluded generated output/coverage directories |
| `packages/core/package.json` | Added the shared adapter contract dependency and ESLint script |
| `packages/adapters/package.json` | Added the shared adapter contract dependency and ESLint script |
| `apps/cli/package.json` | Added the shared adapter contract dependency and ESLint script |
| Other active workspace package manifests | Replaced typecheck-as-lint scripts with ESLint |
| `packages/templates/package.json` | Removed build/test/typecheck/lint tasks from a data-only package with no `src` implementation |
| `packages/shell-integrations/package.json` | Removed build/test/typecheck/lint tasks until real shell integration source exists |
| `packages/storage/package.json` | Removed unused native SQLite dependency pending the actual storage implementation |
| `packages/rules/tsconfig.json` | Changed the compile root/include to the package's actual source layout |
| `packages/core/src/adapter.ts` | Replaced duplicate core adapter interface with shared contract alias |
| `packages/core/src/events.ts` | Reused the canonical adapter input type |
| `packages/core/src/context.ts` | Reused the shared context and propagated truncation state |
| `packages/core/src/pipeline.ts` | Awaited asynchronous adapter detection |
| `packages/core/src/index.test.ts` | Added async adapter detection/truncation coverage |
| `packages/adapters/src/api/index.ts` | Re-exported canonical adapter contracts |
| `packages/adapters/src/shell/command-not-found.ts` | Removed arbitrary exit-127 fallback classification |
| `packages/adapters/src/shell/command-not-found.test.ts` | Added exit-127 false-positive regression test |
| `apps/cli/src/terminal/process.ts` | Added backpressure-aware pipes, cancellation, process-tree termination, TTY inheritance, and I/O error reporting |
| `apps/cli/src/commands/run.ts` | Added adapter injection, truncation propagation, pipeline error reporting, and shared signal mapping |
| `apps/cli/src/commands/run.test.ts` | Added process, stream, cancellation, adapter-composition, and false-positive tests |
| `README.md` | Updated supported diagnostics, process guarantees, adapter package list, and verification note |
| `docs/implementation-log/INDEX.md` | Indexed this summary |

## 5. Design decisions

- A dedicated `@bugbanter/adapter-contract` package avoids a dependency inversion in which the core would need to import the concrete adapters package. Both the core and adapter implementations depend on the small shared contract.
- Adapter detection is asynchronous-capable now, before a larger adapter ecosystem depends on a synchronous-only contract.
- Native child output is streamed instead of manually forwarding each chunk. This uses Node's built-in backpressure behaviour while maintaining separate stdout and stderr channels.
- POSIX process groups and Windows `taskkill /T` use platform-specific process-tree termination approaches. Interactive sessions inherit the user's terminal and do not use detached process groups.
- A numeric exit code is not sufficient evidence of a missing command. Only a native spawn `ENOENT` or recognizable shell diagnostic should produce the command-not-found category.
- The workflow creates a lockfile once and shares it with all matrix jobs so the matrix does not independently resolve potentially different dependency versions.

## 6. Tests added

- Adapter contract: accepts asynchronous detect/parse implementations.
- Core pipeline: awaits asynchronous detection and forwards the output-truncated flag in context.
- Shell adapter: arbitrary application exit code 127 is not recognized as a missing command.
- CLI: a real child process returning 127 is not reported as command-not-found.
- CLI: caller-supplied adapter is invoked through the actual `executeRunCommand` pipeline.
- Process supervisor: large stdout/stderr are streamed while stderr capture remains bounded.
- Process supervisor: stdin reaches a real child process.
- Process supervisor: arguments containing spaces and Unicode are not split or altered.
- Process supervisor: AbortSignal terminates an active child; the test allows Windows' process termination result to differ from POSIX signal reporting.
- Process supervisor: SIGINT and SIGTERM map to conventional shell exit codes.

## 7. Validation executed

| Command | Result | Notes |
|---|---|---|
| `pnpm install --frozen-lockfile` | Not run by this agent | GitHub Actions workflow is configured to generate a lockfile artifact and run frozen installs |
| `pnpm lint` | Not run by this agent | ESLint config and command added |
| `pnpm typecheck` | Not run by this agent | Requires workspace dependency install |
| `pnpm test` | Not run by this agent | Tests added/updated; execution awaits CI |
| `pnpm build` | Not run by this agent | Requires workspace dependency install |
| GitHub Actions matrix | Pending | Will run after the branch/PR update is published |

No test, build, or lint pass is claimed in this summary because the GitHub connector provides repository read/write operations but does not execute the project locally.

## 8. Manual verification

- Inspected the existing CLI, core pipeline, adapters, package manifests, TypeScript configs, README, and prior implementation reports from the repository.
- Verified by source inspection that the CLI now accepts an adapter list and constructs its engine with that list.
- Verified by source inspection that the shell adapter no longer classifies a generic exit code 127 without matching command-not-found text.
- CI execution and real command verification remain pending.

## 9. Limitations and unsupported cases

- The first workflow-generated `pnpm-lock.yaml` is currently published as a CI artifact rather than committed in this change. Commit that artifact after the first workflow run; until then a clean checkout cannot perform a frozen install without obtaining the artifact.
- The repository's programming-language adapters (Python, JavaScript/TypeScript, Rust, C/C++, Go, Java, etc.) remain unimplemented.
- The CLI still uses the shell adapter by default. Adapter injection is available to the application caller; a plugin discovery/loader interface is not implemented.
- The process wrapper does not capture stdout for diagnostics, by design, and interactive inherited-TTY commands are not post-process analyzed.
- Windows process-tree termination depends on the standard `taskkill.exe` utility. Actual Windows behaviour must be confirmed by the CI matrix.
- No VS Code, daemon, SQLite history, Git hooks, or CI diagnostic publisher has been implemented in this milestone.

## 10. Follow-up work

- [ ] Run the new GitHub Actions workflow and fix every failure.
- [ ] Retrieve and commit the generated `pnpm-lock.yaml`; then simplify CI to install the committed lockfile directly.
- [ ] Verify process-tree cancellation on both Ubuntu and Windows runners.
- [ ] Review CI's actual typecheck/build results and remove any remaining workspace-only config issues.
- [ ] Implement the Python adapter as the first end-to-end programming-language diagnostic integration.
