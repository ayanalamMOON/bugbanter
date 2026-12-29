# Core Pipeline, Shell Adapter, Personality, Renderer, and CLI Run Slice

## Task and objective

Follow up on [2026-12-29-repository-diagnostic-baseline.md](./2026-12-29-repository-diagnostic-baseline.md) and `AGENTS.md` by implementing:

1. Workspace build/typecheck/lint configuration fixes across all packages.
2. The core diagnostic pipeline and adapter registry (`@bugbanter/core`).
3. The shell command-not-found adapter (`@bugbanter/adapters`).
4. The personality engine and terminal/JSON renderers (`@bugbanter/personality`, `@bugbanter/renderer`).
5. The first real CLI vertical slice: `bugbanter run` process supervisor (`@bugbanter/cli`).

## Implementation completed

- **Workspace config cleanup:** Added `"noEmit": false` to all 17 remaining workspace `tsconfig.json` files so `tsc -p tsconfig.json` emits JS and declaration files. Updated `lint` scripts in workspace `package.json` files from `eslint .` (undeclared) to `tsc --noEmit -p tsconfig.json` matching `@bugbanter/diagnostic-schema`. Added `main`, `types`, `exports`, and `workspace:*` dependencies for `@bugbanter/core`, `@bugbanter/adapters`, `@bugbanter/personality`, `@bugbanter/renderer`, and `@bugbanter/cli`.
- **Root Vitest config:** Populated `vitest.config.ts` with Node environment test discovery across `apps/`, `packages/`, and `tests/`.
- **Core pipeline (`@bugbanter/core`):** Implemented `AdapterRegistry`, `DiagnosticPipeline`, `DiagnosticEngine`, `PipelineLifecycle`, `DiagnosticContext`, and event types. Pipeline isolates adapter `detect()`, `parse()`, schema validation (`safeValidateDiagnosticEvent`), and lifecycle listener failures into structured `PipelineError` entries and deduplicates diagnostics by fingerprint.
- **Shell command-not-found adapter (`@bugbanter/adapters`):** Implemented `shellCommandNotFoundAdapter`, `extractShellCommandNotFoundMatches`, and `createCommandNotFoundEvent` under `src/` with support for Bash, sh/dash/ash, zsh, fish, PowerShell, and Windows `cmd.exe` command-not-found lines, ANSI escape stripping, SHA-256 stable fingerprinting, and exit code `127` fallback when command context is known.
- **Personality engine (`@bugbanter/personality`):** Implemented Zod-validated `ResponseTemplateSchema`, `PersonalityIdSchema`, and `RoastLevelSchema`; default English templates for `professor`, `sarcastic`, `angry`, `dark`, and `mentor`; automatic downgrade to roast level `0` for `security` diagnostics and classification confidence below `0.6`; session-aware `RepetitionTracker`; deterministic FNV-1a template selection; and control-character sanitization during variable interpolation.
- **Renderers (`@bugbanter/renderer`):** Implemented `renderDiagnosticTerminal` (plain or picocolors output, quiet mode, wrapping, control-character sanitization), `renderDiagnosticJson` (machine-readable canonical event + personality response), and formatting helpers.
- **CLI process supervisor (`@bugbanter/cli`):** Implemented `BoundedTextCollector` (64 KiB cap), `runSupervisedProcess` (`shell: false`, separate command/args, live stdout/stderr streaming, stdin forwarding, signal forwarding for `SIGINT`/`SIGTERM`, exit code preservation, `ENOENT` -> `127`), `parseRunCliOptions`, `executeRunCommand`, and Commander bootstrap for `bugbanter run` with `--personality`, `--roast-level`, `--format`, `--quiet`, `--no-color`, and `--deterministic`. Unimplemented commands (`init`, `analyze`, `explain`, etc.) were intentionally not stubbed.

## Files created

- `packages/core/src/events.ts` - Pipeline input, error, result, and lifecycle event types.
- `packages/core/src/context.ts` - Diagnostic execution context builder.
- `packages/core/src/lifecycle.ts` - Error-isolated lifecycle event emitter.
- `packages/core/src/adapter.ts` - `DiagnosticAdapter` interface and `AdapterRegistry`.
- `packages/core/src/pipeline.ts` - `DiagnosticPipeline` with error boundaries and fingerprint deduplication.
- `packages/core/src/engine.ts` - `DiagnosticEngine` facade.
- `packages/core/src/index.ts` - Public exports for `@bugbanter/core`.
- `packages/core/src/index.test.ts` - Registry, error-isolation, deduplication, and validation tests.
- `packages/adapters/src/api/index.ts` - Reusable adapter contracts decoupled from `@bugbanter/core`.
- `packages/adapters/src/shell/command-not-found.ts` - Shell command-not-found parser and event builder.
- `packages/adapters/src/shell/command-not-found.test.ts` - Multi-shell, ANSI, exit-127, and non-matching tests.
- `packages/adapters/src/index.ts` - Public exports for `@bugbanter/adapters`.
- `packages/personality/src/templates.ts` - Zod schemas and built-in English templates.
- `packages/personality/src/repetition.ts` - Session-aware `RepetitionTracker`.
- `packages/personality/src/tone-manager.ts` - Professional downgrade rules for security and low confidence.
- `packages/personality/src/template-selector.ts` - Matching, freshness, and deterministic template selector.
- `packages/personality/src/personality-engine.ts` - `PersonalityEngine` with safe variable interpolation.
- `packages/personality/src/index.ts` - Public exports for `@bugbanter/personality`.
- `packages/personality/src/index.test.ts` - Roast level, safeguard downgrade, sanitization, and determinism tests.
- `packages/renderer/src/formatting/index.ts` - Terminal sanitization and word-wrapping helpers.
- `packages/renderer/src/terminal/index.ts` - Human-readable terminal renderer.
- `packages/renderer/src/json/index.ts` - Machine-readable JSON renderer.
- `packages/renderer/src/index.ts` - Public exports for `@bugbanter/renderer`.
- `packages/renderer/src/index.test.ts` - Plain, quiet, sanitization, and JSON renderer tests.
- `apps/cli/src/terminal/streams.ts` - Bounded stderr capture buffer.
- `apps/cli/src/terminal/process.ts` - Supervised child-process runner.
- `apps/cli/src/commands/run.ts` - `bugbanter run` option parser and command executor.
- `apps/cli/src/commands/run.test.ts` - Child-process preservation, `ENOENT`, and option validation tests.
- `apps/cli/src/bootstrap.ts` - Commander CLI program defining `bugbanter run`.
- `apps/cli/src/index.ts` - Executable CLI entry point.
- `docs/implementation-log/2026-12-29-core-pipeline-shell-cli-slice.md` - This summary.

## Files modified or removed

- `vitest.config.ts` - Replaced empty file with Node test configuration.
- `apps/*/tsconfig.json` and `packages/*/tsconfig.json` (17 files, excluding `packages/diagnostic-schema/tsconfig.json`) - Added `"noEmit": false`.
- `apps/*/package.json` and `packages/*/package.json` (12 untouched packages) - Replaced `"lint": "eslint ."` with `"lint": "tsc --noEmit -p tsconfig.json"`.
- `packages/core/package.json` - Added exports, build/lint alignment, and `@bugbanter/diagnostic-schema` dependency.
- `packages/adapters/package.json` - Added exports, build/lint alignment, and `@bugbanter/diagnostic-schema` dependency.
- `packages/personality/package.json` - Added exports, build/lint alignment, `@bugbanter/diagnostic-schema`, and `zod` dependencies.
- `packages/renderer/package.json` - Added exports, build/lint alignment, `@bugbanter/diagnostic-schema`, and `@bugbanter/personality` dependencies.
- `apps/cli/package.json` - Added `bin`, exports, build/lint alignment, and workspace dependencies.
- `docs/implementation-log/INDEX.md` - Added this summary entry.

## Design decisions

- `@bugbanter/adapters` defines a structurally compatible `DiagnosticAdapterContract` while depending only on `@bugbanter/diagnostic-schema` and `zod`, avoiding circular dependencies with `@bugbanter/core`.
- New adapter source lives under `packages/adapters/src/` to match `packages/adapters/tsconfig.json` (`"rootDir": "src"`). Pre-existing empty 0-byte scaffold files outside `src/` were left untouched to avoid churn.
- Child processes run with `shell: false` and separate argument arrays. `stdout` and `stderr` stream straight through, and diagnostics are emitted to `stderr` after the child exits so native stdout output is never corrupted.
- Unknown or missing template variables resolve safely to empty strings, and control characters are stripped before interpolation and terminal rendering.

## Tests added

- `packages/core/src/index.test.ts` - Duplicate adapter rejection, error boundary isolation, fingerprint deduplication, and invalid diagnostic rejection.
- `packages/adapters/src/shell/command-not-found.test.ts` - Bash, sh, zsh, fish, PowerShell, cmd.exe, ANSI sequences, exit-code-127 fallback, and unrelated error rejection.
- `packages/personality/src/index.test.ts` - Roast level `0`, security/low-confidence downgrade, control-character sanitization, and deterministic selection.
- `packages/renderer/src/index.test.ts` - Non-color terminal rendering, quiet mode, sanitization, and JSON serialization.
- `apps/cli/src/commands/run.test.ts` - Preserved stdout/stderr/exit code from a real Node child process, `ENOENT` exit `127` with JSON diagnostic output, and strict CLI option parsing.

## Validation executed

- **Passed:** `node --version` reported `v26.13.1` (outside sandbox; inside sandbox `node` and `pnpm` returned `Access is denied`).
- **Passed:** JSON manifest validation across `package.json`, `apps/`, and `packages/` (`All JSON manifests valid`).
- **Passed:** Node 26 syntax check (`node --check`) across all 31 created `.ts` files (`Checked 31 files, failures: 0`).
- **Passed:** Placeholder marker scan (`TODO`, `FIXME`, `TBD`, `Not implemented`) across all new files returned 0 matches.
- **Blocked / Not run:** `pnpm install`, `pnpm build`, `pnpm typecheck`, `pnpm lint`, and `pnpm test` (Vitest) could not run because the global `npm`, `npx`, and `pnpm` shims in `C:\nvm4w\nodejs` fail with `MODULE_NOT_FOUND` (missing `C:\nvm4w\nodejs\node_modules`) and no `node_modules` directory or lockfile exists in the workspace yet.
- **Not run:** `git status` / `git diff` because the workspace is not a Git repository.

## Manual verification

- Verified all JSON manifests parse cleanly with `node -e`.
- Verified TypeScript syntax of all 31 new source/test files with `node --check`.
- Did not execute the compiled CLI binary or Vitest suite due to missing workspace dependencies (`node_modules`) and broken global `pnpm`/`npm` shims.

## Limitations and unsupported cases

- Workspace dependencies are not installed yet (`pnpm-lock.yaml` and `node_modules` are absent), so TypeScript cross-package typechecking (`tsc --noEmit`) and Vitest runtime tests have not been executed yet.
- Only `bugbanter run` is implemented in the CLI. Commands listed as future direction in `AGENTS.md` (`init`, `analyze`, `explain`, `config`, `history`, `rules`, `doctor`, `shell`) are intentionally not implemented.
- Built-in personality templates currently cover `en` with full coverage for `build-shell-config` and professional fallbacks for other categories.
- Empty 0-byte scaffold directories still exist in `packages/adapters/` outside `src/` and across unimplemented packages.

## Follow-up work

1. Repair the local `pnpm`/`npm` installation (or use a working standalone `pnpm` 12.31.0 binary), run `pnpm install` to generate `pnpm-lock.yaml`, then run `pnpm typecheck`, `pnpm build`, `pnpm test`, and `pnpm lint`.
2. Fix any strict TypeScript or Vitest findings surfaced by the first real workspace run (especially Zod v4 / Commander v15 type nuances).
3. Implement the Python runtime/compiler diagnostic adapter with real fixture tests against `fixtures/python/`.
4. Expand personality templates for Python and JavaScript/TypeScript diagnostic categories.
