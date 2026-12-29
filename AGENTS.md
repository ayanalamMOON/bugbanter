# BugBanter Agent Instructions

> **This file is the operating brief for every AI coding agent working in this repository.**
> Read it before changing files. Follow it for implementation, code generation, refactoring,
> testing, documentation, and review tasks.

## 1. Mission

Build **BugBanter**, a local-first, language-agnostic developer diagnostics companion that
turns programming and tooling errors into useful, context-aware explanations delivered with
customizable humour.

BugBanter is not merely a collection of funny error strings and must not become a thin wrapper
around one compiler. Its core product is a reusable diagnostic pipeline:

1. Ingest diagnostics from shells, compilers, runtimes, linters, tests, language servers, IDEs,
   and CI systems.
2. Convert source-specific messages into a versioned, language-neutral diagnostic model.
3. Classify the issue and estimate how confidently it is understood.
4. Enrich it with evidence-based explanations and possible corrections.
5. Select a personality and a suitable response template.
6. Render the response in the terminal, editor, JSON, or another supported destination.
7. Preserve the original tool's semantics and diagnostics.

The product should make development more entertaining without making it less reliable. The
technical explanation is authoritative; humour is a presentation layer.

### Product principles

- **Correctness before comedy.** A joke attached to the wrong error is a BugBanter defect.
- **Preserve native behaviour.** Never hide or falsify compiler/runtime output, exit codes,
  signals, stdout, stderr, or process behaviour.
- **Local-first and offline-first.** Core features must work without an account, network
  connection, external service, or LLM.
- **Language-neutral core, language-specific adapters.** Do not leak compiler-specific parsing
  logic into the core pipeline.
- **Composable and extensible.** New adapters, rules, renderers, personalities, and template
  packs should have explicit contracts.
- **Evidence-based suggestions.** Never invent a fix, diagnostic code, source location, or
  confidence score.
- **Respectful humour.** Roast the code, the situation, or the toolchain, never a person's
  identity, protected characteristics, mental health, or personal circumstances.
- **Useful under pressure.** Quiet, professional, summary, and disable modes are essential.

## 2. What exists in this repository

The repository began as a structural scaffold. Many `.ts`, `.js`, and fixture files are
intentionally empty. Empty files and `.gitkeep` files are not implementations.

The current top-level layout is:

- `apps/cli/`: command-line application and process/terminal handling.
- `apps/vscode-extension/`: VS Code integration.
- `apps/daemon/`: optional local service for shared sessions or editor communication.
- `packages/core/`: diagnostic pipeline and orchestration.
- `packages/diagnostic-schema/`: canonical diagnostic types and validation.
- `packages/adapters/`: source-specific diagnostic adapters.
- `packages/parsers/`: reusable SARIF, LSP, JSON, Tree-sitter, and text-fallback parsers.
- `packages/classifier/`: categories, pattern matching, and confidence handling.
- `packages/intelligence/`: context analysis, explanations, typo detection, and corrections.
- `packages/personality/`: personality selection, repetition handling, and contextual response logic.
- `packages/rules/`: built-in diagnostic rules and rule engine.
- `packages/templates/`: personality packs, message packs, and locales.
- `packages/renderer/`: terminal, JSON, HTML, and VS Code rendering.
- `packages/shell-integrations/`: Bash, zsh, fish, and PowerShell hooks.
- `packages/plugin-sdk/`: public contracts and plugin loading.
- `packages/configuration/`: configuration parsing, defaults, and validation.
- `packages/storage/`: local SQLite persistence and migrations.
- `packages/shared/`: common low-level utilities.
- `integrations/`: Git, GitHub Actions, and generic CI integrations.
- `fixtures/`: deliberately malformed or diagnostic-producing language examples.
- `tests/`: unit, integration, contract, golden, snapshot, and cross-platform tests.
- `docs/`: architecture, adapter, rule, personality, plugin, configuration, and roadmap docs.
- `examples/`: real examples for custom adapters, rules, and personalities.

The scaffold includes root workspace metadata and package manifests, but do not assume every
manifest, dependency version, TypeScript setting, workspace script, or build relationship is
already correct. Audit and make the repository genuinely installable, testable, and buildable
as part of the early foundation work.

## 3. Technical direction

Use the existing repository direction unless an evidence-based engineering reason requires a
documented change.

- Primary implementation language: **TypeScript**.
- Runtime: **Node.js**, respecting the engine range in the current root `package.json`.
- Workspace: **pnpm workspaces**.
- Build orchestration: **Turborepo**, where it adds value.
- Runtime input validation: **Zod** or another consistently applied schema validator.
- Tests: **Vitest** unless the project already establishes a better compatible choice.
- Local persistence: **SQLite** for opt-in local history and preferences.
- Editor integration: official **VS Code Extension API**.
- Syntax analysis: **Tree-sitter** as a syntax-oriented tool, not a replacement for semantic
  compiler diagnostics.
- Interoperability: support structured formats and protocols such as **SARIF** and **LSP**
  where they fit the source.
- Configuration and humour packs: readable, validated data formats such as YAML or JSON.

### Dependency policy

- Inspect installed/current package versions and official documentation before relying on
  version-sensitive APIs.
- Do not add dependencies just because they are fashionable. Explain why each nontrivial
  dependency is needed.
- Do not use `"latest"` as a committed dependency version. Pin compatible version ranges and
  maintain the lockfile.
- Avoid duplicate libraries that solve the same problem.
- Keep core packages independent of UI frameworks, network clients, and optional AI providers.
- Do not introduce a network service or hosted backend for core functionality.
- If a native/Rust/WASM component is proposed, first identify a measurable need and define its
  build, distribution, fallback, and cross-platform implications.

## 4. Required architecture

Keep the principal flow explicit:

`source -> adapter/parser -> normalized diagnostic -> classifier -> intelligence -> personality -> renderer -> output`

### 4.1 Canonical diagnostic model

Create and maintain one versioned diagnostic contract in `packages/diagnostic-schema/`.
It should be capable of representing, at minimum:

- Schema version.
- Stable event identifier and repeatable fingerprint.
- Timestamp.
- Source identity: adapter, source kind, tool name, and tool version when known.
- Programming language or tool ecosystem when known.
- Original diagnostic message and original diagnostic code when available.
- Severity and normalized category.
- File, line, column, and range when available.
- Source snippet and related diagnostic information when safe and available.
- Stack trace or structured details where appropriate.
- Evidence-backed suggestions, each with a description, optional replacement, and confidence.
- Classification confidence and provenance for inferred fields.

Do not discard the original message when normalizing. Unknown fields should remain explicitly
unknown rather than being guessed. Make schema evolution deliberate and test compatibility.

### 4.2 Adapter boundaries

Adapters own source-specific detection and parsing. They must return canonical diagnostics and
must not own humour, terminal formatting, persistence, or global CLI state.

Provide explicit contracts for:
- Adapter identity and supported source/tool information.
- Detection or applicability.
- Parsing structured or captured diagnostic input.
- Adapter-specific error handling.
- Source/tool version and provenance where available.

Prefer input supplied by native structured APIs:
1. Compiler/runtime APIs and structured output.
2. LSP/IDE diagnostic APIs.
3. SARIF and other documented structured formats.
4. JSON emitted by tools.
5. Tree-sitter or language-specific AST analysis for syntax/context rules.
6. Narrow, tested text parsers as a fallback.

Text parsing must never be presented as more reliable than it is. Handle malformed, partial,
unknown, and version-changed output gracefully.

Initial language/tool priorities:

1. Shell command-not-found: Bash, then zsh, fish, and PowerShell.
2. Python runtime/compiler diagnostics.
3. JavaScript and TypeScript runtime/compiler diagnostics.
4. Rust compiler/Cargo diagnostics.
5. C and C++ through GCC and Clang.
6. Go build and test output.
7. Java compiler/runtime diagnostics.
8. C#, PHP, Ruby, SQL, R, Lua, Kotlin, Swift, and additional ecosystems as later adapters.

This is a roadmap, not a requirement to implement every adapter in one task. Complete and test
one vertical slice before broadening coverage.

### 4.3 Classification

Classify diagnostics into stable, language-independent categories. The initial families include:

- Syntax and grammar.
- Undefined symbol/identifier/function.
- Type mismatch.
- Missing dependency/import/module.
- Runtime exception.
- Logic or suspicious control flow.
- Asynchronous/concurrency issue.
- Test/assertion failure.
- Security finding.
- Build, shell, or configuration/tooling issue.
- Unknown/unclassified.

Use native diagnostic codes and structured evidence before heuristics. Keep confidence scoring
calibrated and explainable. Low-confidence classification must fall back to a conservative
explanation instead of a confident, specific roast or fix.

### 4.4 Intelligence and corrections

Suggestions must use evidence from compiler suggestions, source context, lexical scope,
available symbols, syntax trees, or deterministic rules. A simple string-distance match is not
enough to justify a confident correction.

Do not automatically edit source code in the initial product. Suggestions should be reviewable
and clearly distinguished from applied edits. Never execute a suggested correction.

### 4.5 Personality and template system

Personality logic must be independent of diagnostic detection and classification.

Initial personalities:
- Professor: educational, dry, lightly sarcastic.
- Sarcastic Compiler: concise and deadpan.
- Angry Terminal: dramatic but not abusive.
- Dark Humourist: absurd and cynical while remaining respectful.
- Friendly Mentor: supportive and playful.

Support configurable roast levels:
- 0: professional diagnostics only.
- 1: gentle humour.
- 2: sarcastic humour.
- 3: exaggerated/dramatic humour.

Templates should be data-driven, validated, locale-aware, and independently testable. They must
declare supported categories, languages/tool contexts where applicable, intensity, and required
template variables. Escape/untrusted-input-handle all interpolated compiler messages, identifiers,
paths, and snippets. Prevent missing variables from producing broken output.

Avoid repeated messages with session-aware history and deterministic selection when requested.
Serious security, data-loss, destructive-operation, and production incidents should default to
professional or subdued messaging.

### 4.6 Renderers

Keep rendering separate from analysis. At minimum, support:
- Human-readable terminal output.
- Machine-readable JSON output.
- A renderer contract usable by the VS Code extension.

Terminal rendering must respect TTY/non-TTY environments, colour support, terminal width,
accessibility, and quiet/professional modes.

### 4.7 Process and shell integrity

The CLI wrapper must behave like a reliable process supervisor, not a lossy text filter.

Preserve:
- Child process exit code.
- Signal termination semantics as far as the platform permits.
- stdout and stderr separation.
- Streaming behaviour for long-running commands.
- stdin forwarding and interactive commands where supported.
- Working directory and environment variables.
- Paths containing spaces and non-ASCII characters.
- Correct behaviour in CI and non-interactive shells.

Pass executable and arguments separately to process APIs. Do not build shell command strings
from untrusted input. Do not swallow output or block on unbounded buffering. Handle child
process errors, user interruption, and adapter failures without replacing the original failure.

Shell hooks must be opt-in, reversible, idempotent, and must chain or preserve pre-existing user
handlers. Never overwrite a user's shell configuration without explicit consent and a backup.

### 4.8 Storage and privacy

Core functionality must work without SQLite or a daemon. Persistence is an optional capability.

- Store history and preferences locally by default.
- Do not collect or transmit source code, diagnostics, paths, or telemetry by default.
- Any future remote/LLM integration must be explicitly opt-in, disclose what data is sent, and
  permit users to disable it.
- Avoid storing full source snippets unless necessary and configured by the user.
- Provide retention/clear-history controls if diagnostic history is implemented.
- Redact secrets and credentials from logs and error reports.

## 5. Product commands and expected direction

The CLI is expected to grow toward these commands:

- `bugbanter init`: initialize user/project configuration.
- `bugbanter run -- <command> [args...]`: execute and observe a command.
- `bugbanter analyze <path>`: analyze supported sources or reports.
- `bugbanter explain`: explain supplied or previously captured diagnostics.
- `bugbanter config`: inspect and change configuration.
- `bugbanter history`: view locally stored diagnostic history.
- `bugbanter rules`: list or inspect enabled rules.
- `bugbanter doctor`: inspect supported tools, versions, and integrations.
- `bugbanter shell install|uninstall|status`: manage shell integration.

Do not claim a command is supported until it has working behaviour, help text, tests, and
documented limitations. Prefer a small set of reliable commands over a large CLI full of stubs.

## 6. Implementation sequence

Work in small, complete, verifiable vertical slices. Do not attempt to implement the whole
roadmap in one generation.

Recommended sequence:

1. **Repository foundation:** inspect and repair workspace configuration, package boundaries,
   scripts, TypeScript settings, formatting/linting, test setup, package exports, and lockfile.
   Establish a reproducible install, build, test, lint, and typecheck workflow.
2. **Diagnostic schema:** implement runtime validation, types, schema version, identifiers,
   fingerprints, severity, categories, source metadata, and schema tests.
3. **Core pipeline:** implement the actual pipeline, adapter registry, event flow, error
   boundaries, and lifecycle.
4. **Renderer and personality:** implement validated templates, personality selection,
   repetition prevention, terminal output, and JSON output.
5. **First real vertical slice:** implement shell command-not-found and a functional
   `bugbanter run` process wrapper, preserving process semantics.
6. **Python adapter:** parse actual Python diagnostics and exceptions, with real executable
   fixtures and integration tests.
7. **JavaScript/TypeScript adapters:** use documented runtime/compiler diagnostics and test
   real examples.
8. **Further compiler adapters:** Rust, C/C++, Go, Java, then other ecosystems.
9. **Analysis intelligence:** deterministic typo suggestions, AST/source context, rule engine,
   and confidence handling.
10. **VS Code extension:** consume existing editor diagnostics without replacing their owners;
    add a dedicated BugBanter panel and user controls.
11. **Git/CI/plugin ecosystem:** integrate only after the shared contracts are stable.
12. **Advanced features:** optional daemon, local analytics, custom packs, and optional AI
    explanations after the deterministic core is reliable.

At the start of each task, inspect the repository and implementation log to determine what is
actually complete. Continue from the real state; do not assume that a previous agent completed
something merely because a file exists.

## 7. Non-negotiable implementation rules: no placeholder code

The user explicitly requires **real working implementation, not placeholder code**.

Never add or leave any of the following in production code:

- Empty function bodies or empty source files presented as implemented features.
- `TODO`, `FIXME`, `TBD`, `coming soon`, or "implement later" in a delivered feature.
- `throw new Error("Not implemented")` or equivalent.
- Fake adapters that return hardcoded diagnostics instead of parsing actual input.
- Fake command success, simulated process results, or canned output presented as real detection.
- In-memory demo data presented as real persistence.
- Hardcoded "success" responses that bypass the operation.
- Interfaces without a functioning implementation when the task claims the feature is complete.
- Tests that only assert that a mock returns the value configured in the same test.
- Catch-all error handlers that silently discard errors.
- Commented-out code used in place of implementation.

A type/interface definition is acceptable when it is a necessary contract, but do not call a
feature implemented until at least one real implementation exercises that contract.

Test doubles and synthetic fixtures are allowed only inside tests/fixtures and must be clearly
identified. They must not replace real adapter or process behaviour in production.

If a feature cannot be completed in the current task:
1. Reduce scope to a smaller, working vertical slice.
2. Implement and test that slice fully.
3. State exactly what remains unsupported in the implementation summary.
4. Do not create fake functionality to make a command appear complete.

Do not create numerous speculative files merely to fill the directory tree. Add files when they
serve an implemented responsibility. Delete or consolidate obsolete scaffold files when
appropriate, while preserving the intended architecture.

## 8. Required agent workflow for every task

Before editing:

1. Read this `AGENTS.md`.
2. Inspect `git status` and preserve pre-existing user changes.
3. Inspect relevant package manifests, source files, tests, docs, and recent
   `docs/implementation-log/` entries.
4. Identify the smallest useful end-to-end task and its acceptance criteria.
5. Check official documentation for version-sensitive compiler, runtime, shell, editor, or
   package APIs.
6. State a concise implementation plan in the agent's response when the environment supports it.

During implementation:

1. Implement real behaviour, not scaffolding.
2. Add or update tests with the feature.
3. Update package exports, scripts, dependency metadata, and docs as needed.
4. Keep modules cohesive and avoid circular dependencies.
5. Handle malformed and untrusted input.
6. Do not silently change public contracts; document and test migrations.
7. Avoid unrelated formatting or refactoring.
8. Keep changes small enough to review.

After implementation:

1. Run focused tests first.
2. Run typecheck, lint, and build for all affected packages.
3. Run the full repository checks when practical.
4. Inspect the final diff and ensure no accidental files, secrets, generated clutter, or
   placeholder implementations remain.
5. Fix failures introduced by the change. If an unrelated pre-existing failure blocks a check,
   record the exact failure and why it is unrelated.
6. **Create the implementation summary file described in Section 9.**
7. Update the implementation-log index.
8. Report exactly what was implemented, tested, not tested, and left unsupported.

Never say a test passed unless it was actually executed and passed. Include the actual command
and a truthful outcome. Never claim a build, test, or integration works based only on reading
the code.

## 9. Mandatory implementation summary after every implementation/generation

After each completed implementation task or code-generation batch, create one new Markdown
summary file:

`docs/implementation-log/YYYY-MM-DD-<short-task-slug>.md`

Use the current date at the time of work. If a file with that name already exists, add a
descriptive suffix rather than overwriting it. The summary is part of the implementation, not
an optional follow-up.

Also update:

`docs/implementation-log/INDEX.md`

The index must list summaries in reverse chronological order with a one-line description and
links to each summary.

Every summary must contain these sections:

1. **Task and objective** — what was requested and the intended outcome.
2. **Implementation completed** — concrete behaviour that now works.
3. **Files created** — each new file and its purpose.
4. **Files modified or removed** — each relevant change and reason.
5. **Design decisions** — important architecture or API choices and trade-offs.
6. **Tests added** — what each important test validates.
7. **Validation executed** — exact commands executed and actual results. Clearly distinguish
   passed, failed, skipped, and not run.
8. **Manual verification** — real commands or workflows exercised, if any.
9. **Limitations and unsupported cases** — be explicit; never hide incomplete support.
10. **Follow-up work** — the next concrete tasks, not vague aspirations.

The summary must be factual and specific enough that another agent can continue without
repeating the investigation. Include relevant package names, public commands, schema/API
changes, compatibility implications, and unresolved failures.

If an agent only performs investigation and does not change or generate implementation, it
should create a research note only when the investigation is substantial and useful. Do not
create a misleading implementation summary for work that was not implemented.

### Summary quality rules

- Do not write "implemented the adapter" if it only defines an interface.
- Do not write "tests pass" without a command and observed result.
- Do not omit failed or skipped checks.
- Do not state that unsupported languages are supported.
- Do not copy generic boilerplate into every summary.
- Do not overwrite earlier summaries.
- Include generated files and the command/process used to generate them.
- Keep sensitive values, credentials, source secrets, and private code out of summaries.

## 10. Definition of done

A task is complete only when all applicable points are true:

- The requested behaviour exists in executable, integrated code.
- Public inputs are validated and failures are handled.
- The implementation is connected to the real application path.
- Tests cover success, failure, malformed input, and important edge cases.
- Typecheck, lint, build, and relevant tests pass, or blockers are documented truthfully.
- User-facing help and documentation match actual behaviour.
- No placeholder code remains in the delivered scope.
- The mandatory dated implementation summary exists and is indexed.
- The final agent response reports the implementation and verification honestly.

A directory, source file, interface, command name, screenshot, or README claim is not proof of
a working feature.

## 11. Engineering quality and style

- Use strict TypeScript and avoid `any`; justify unavoidable escapes.
- Prefer small pure functions for classification and template selection.
- Use explicit error types and preserve causal context.
- Validate data at external boundaries.
- Keep adapter parsing deterministic and fixture-driven.
- Do not use regular expressions as the sole parser for a language or compiler when structured
  output or a parser is available.
- Use stable public exports and documented package boundaries.
- Keep terminal output useful when colour is disabled or output is redirected.
- Add accessibility and non-colour cues to important status output.
- Make randomness seeded/injectable in tests.
- Avoid global mutable state; scope history and repetition state to a user/session/project.
- Add timeouts and bounded resource usage for external process handling.
- Never execute untrusted output, template content, plugin code, or suggested fixes.
- Keep plugin loading explicit and safe. Do not run arbitrary packages automatically.
- Use meaningful names and comments that explain why, not comments that narrate obvious code.
- Keep user-facing humour concise and technically accurate.

## 12. When uncertain

Do not guess at compiler output formats, language semantics, shell behaviour, or editor APIs.
Inspect official documentation and create a fixture from the real tool where possible.

When source output differs across tool versions, preserve the raw output and add version-aware
handling or a graceful unknown-diagnostic fallback.

When two designs are plausible, prefer the simpler design that preserves the architecture and
can be tested end-to-end. Record significant trade-offs in the implementation summary.

When blocked by missing toolchains, implement unit tests using captured real fixtures and make
the integration test report an explicit environment skip. Do not fabricate a successful run.

## 13. First task recommendation

If the repository has not yet received implementation, begin with **Repository Foundation**:

- Verify the workspace installs cleanly.
- Replace unpinned or unsuitable dependency declarations with deliberate compatible versions.
- Ensure package manifests, exports, TypeScript configs, and workspace references are coherent.
- Configure actual lint, test, build, and typecheck workflows.
- Remove scaffold-only scripts that falsely imply functionality, or implement them.
- Add a concise architecture decision record describing package dependency direction.
- Run the checks and record the actual baseline.

Then implement the diagnostic schema and first end-to-end CLI/Python/shell vertical slice. Do not
start by generating all language adapters or filling every directory.

---

**The standard for this repository:** every delivered feature must do real work, preserve the
developer's existing toolchain behaviour, have tests, and leave a useful implementation
summary for the next agent.
