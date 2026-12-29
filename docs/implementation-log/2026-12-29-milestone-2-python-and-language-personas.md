# Milestone 2: Python Diagnostics and Language-Aware Personas

- **Date:** 2026-12-29
- **Branch:** milestone-2/python-and-language-personas
- **Scope:** Python runtime/tool diagnostics, adapter integration, language-specific developer archetypes, persistent persona configuration, CLI and documentation

## 1. Objective

Add a structured Python diagnostic adapter and a language-aware developer-persona system. Python is diagnosed across interpreter tracebacks, source positions, test failures, static-analysis records and dependency resolution. The persona system provides defaults for Python, JavaScript/TypeScript, Java and Rust while allowing developers to override archetype, voice and roast intensity independently.

## 2. Python diagnostic adapter

Added the Python adapter under packages/adapters/src/python/ with focused modules:

- common.ts: exception taxonomy, safe suggestions, ANSI/OSC stripping, event creation, stable fingerprints, confidence and truncation metadata.
- traceback.ts: CPython traceback parsing, source frames, syntax spans, chained exception sections, ExceptionGroup leaves and IPython cell frames.
- tooling.ts: tool identification and output parsers for common Python toolchain diagnostics.
- index.ts: adapter contract implementation and public exports.

### Runtime and interpreter coverage

- Standard CPython traceback frames and innermost source location.
- SyntaxError, IndentationError and TabError with caret/tilde span extraction.
- Multiple tracebacks in one captured stream.
- Exception chaining through direct-cause/context separators.
- Python 3.11+ ExceptionGroup / BaseExceptionGroup leaf diagnostics.
- IPython Cell In[n] frames.
- Standard Python warning classes.
- Fatal Python error / faulthandler reports with the best available frame.
- ANSI CSI/OSC and terminal escape stripping before parsing.

### Python tooling coverage

| Tool | Supported formats |
|---|---|
| pytest | Short FAILED/ERROR summaries and collection errors |
| unittest | FAIL/ERROR summary entries |
| Ruff | Full multi-line output, concise output and JSON diagnostic arrays |
| Flake8 | Standard concise text diagnostics |
| Pylint | Text diagnostics and JSON message arrays |
| mypy | Standard text diagnostics with optional error codes |
| Pyright | Text diagnostics and JSON generalDiagnostics |
| pip / uv | Common package-not-found and dependency-resolution conflict messages |

The adapter uses evidence from both command context and output format to identify wrapped tools such as uv run ruff or python -m pytest. Ruff/Pylint/Pyright JSON parsing checks object shape and field types before conversion; JSON is never evaluated.

### Canonical diagnostic behaviour

- Events use schema v1.0 with Python language/ecosystem metadata.
- Fingerprints are stable across timestamps and include tool, code, location and normalized message.
- Source line/column positions use one-based coordinates; Pyright's zero-based JSON ranges are converted.
- The primary location is the innermost runtime frame or the static-tool source position.
- Raw events retain selected tool evidence, rule/test identifiers, truncated-output state and bounded frame/traceback metadata.
- Common exception families receive evidence-specific suggestions.
- No suggestion modifies a file, runs a command, installs a dependency or escalates permissions.

### Output capture

Extended the process result with bounded stdout capture in addition to bounded stderr capture. Both streams are still forwarded to their original destinations and are independently sent through the diagnostic engine. This is necessary because linter/build tools can emit diagnostics on stdout. Duplicate fingerprints across the two streams are suppressed before rendering. Truncation is propagated to the adapter and reduces confidence with an explicit warning suggestion.

## 3. Language-aware developer archetypes

Added packages/personality/src/archetypes.ts with four debugging lenses:

| Archetype | Name | Primary focus |
|---|---|---|
| pythonic-pragmatist | The Pythonic Pragmatist | Traceback, Python data model, readable/idiomatic corrections |
| async-detective | The Async Detective | Promise/event-loop state, runtime values and module/package boundaries |
| jvm-architect | The JVM Architect | Static types, JVM/classpath/modules and lifecycle contracts |
| ownership-coach | The Ownership Coach | Moves/borrows, lifetimes, trait bounds and safe error propagation |

Language defaults:

| Language | Default archetype | Default voice | Roast level |
|---|---|---|---|
| Python | pythonic-pragmatist | mentor | 1 |
| JavaScript | async-detective | professor | 1 |
| TypeScript | async-detective | professor | 1 |
| Java | jvm-architect | professor | 1 |
| Rust | ownership-coach | mentor | 1 |

Archetype, voice and roast level are separate. The response includes the selected lens name, debugging approach and focus areas. Existing safety downgrades for security and low-confidence diagnostics remain authoritative.

Language inference checks script extensions and recognised executables. A manual --language override handles wrappers/custom launchers. The built-in defaults are configuration-ready for JavaScript/TypeScript, Java and Rust; their diagnostic parsers are not implemented in this milestone.

## 4. Persistent user configuration

Implemented the previously empty @bugbanter/configuration package:

- Versioned, strict Zod schema for per-language overrides.
- YAML load/save.
- Default path support for BUGBANTER_CONFIG_PATH, XDG config home, Windows APPDATA and the user config directory.
- Atomic temporary-file write/rename.
- Owner-only file/directory modes on filesystems supporting POSIX permissions.
- Independent set/reset of a language profile.
- Helpful parse and validation errors.

Example configuration:

~~~yaml
version: 1
languages:
  python:
    archetype: pythonic-pragmatist
    personality: mentor
    roastLevel: 1
  javascript:
    archetype: async-detective
    personality: professor
    roastLevel: 2
  java:
    archetype: jvm-architect
  rust:
    archetype: ownership-coach
~~~

## 5. CLI integration

- Default adapter registry now includes shell command-not-found and Python diagnostics.
- bugbanter run infers language from command/script where possible, resolves the saved user persona, and supplies archetype metadata to the response engine.
- --language and --archetype provide one-run overrides.
- Existing --personality and --roast-level now override, rather than suppress, the language default.
- Added bugbanter persona list, show, set, reset and path.

Examples:

~~~bash
bugbanter run -- python app.py
bugbanter run -- python -m pytest -q
bugbanter run -- ruff check .
bugbanter run --language python --archetype ownership-coach -- python app.py

bugbanter persona list
bugbanter persona show
bugbanter persona set python pythonic-pragmatist --personality mentor --roast-level 1
bugbanter persona reset python
~~~

## 6. Files added

- packages/personality/src/archetypes.ts and archetypes.test.ts
- packages/configuration/src/index.ts and index.test.ts
- packages/adapters/src/python/common.ts
- packages/adapters/src/python/traceback.ts
- packages/adapters/src/python/tooling.ts
- packages/adapters/src/python/index.ts
- packages/adapters/src/python/index.test.ts
- packages/adapters/src/python/tooling.test.ts
- apps/cli/src/commands/persona.ts
- docs/python-diagnostics.md
- docs/language-personas.md
- docs/implementation-log/2026-12-29-milestone-2-python-and-language-personas.md

## 7. Files modified

- packages/adapters/package.json: Python subpath export.
- packages/adapters/src/index.ts: root exports for Python adapter and diagnostic helpers.
- packages/personality/src/index.ts: public archetype schemas, defaults, resolution and inference.
- packages/personality/src/personality-engine.ts: language persona resolution and metadata.
- packages/personality/src/templates.ts: category-wide fallback templates for all existing voices.
- packages/personality/src/index.test.ts: language-default selection.
- packages/configuration/package.json: package exports, scripts and personality dependency.
- packages/renderer/src/terminal/index.ts: archetype lens/approach/focus display.
- apps/cli/package.json: configuration package dependency.
- apps/cli/src/bootstrap.ts: persona command registration and language/archetype options.
- apps/cli/src/commands/run.ts: language inference, config resolution, stdout/stderr analysis, adapter registration and persona resolution.
- apps/cli/src/commands/run.test.ts: Python runtime/pytest/Ruff integration tests, stdout analysis and option validation.
- apps/cli/src/terminal/process.ts: bounded stdout capture alongside stderr capture.
- README.md: Python support, persona commands and status.
- docs/implementation-log/INDEX.md: new summary index entry.

## 8. Tests added

- CPython traceback with innermost frame/source snippet.
- SyntaxError caret span and one-based columns.
- Chained direct-cause exceptions.
- ExceptionGroup leaf extraction.
- ANSI terminal escapes.
- Multiple tracebacks in one capture.
- False-positive unrelated text.
- Truncated-output metadata and confidence note.
- Ruff full/concise/JSON formats.
- Flake8 concise output.
- Pylint text/JSON output and severity.
- mypy text error and undefined symbol.
- Pyright text/JSON, including zero-based to one-based position conversion.
- pytest FAILED and collection-error summaries.
- unittest FAIL summary.
- pip/uv dependency resolution.
- Python warnings and fatal runtime reports.
- Language default archetype resolution and independent manual override.
- CLI Python language persona integration.
- stdout diagnostic capture and bounded stdout buffer.
- Cross-platform config path and YAML round-trip tests.

## 9. Validation

**GitHub Actions result:** pending at time of this commit.  
**Target matrix:** Node.js 22/24 on Ubuntu and Windows.  
**Expected checks:** frozen workspace install, ESLint, TypeScript typecheck, Vitest, Turbo build.

No lint, typecheck, test or build pass is claimed until the workflow for this branch reports success. Any CI failures will be investigated and fixed in follow-up commits.

## 10. Explicit boundaries

- Python runtime and common toolchain output are implemented; this is not a full static Python type checker or AST engine.
- Pytest JUnit XML, mypy JSON, Flake8 JSON, arbitrary plugin JSON and full IDE/LSP streams are not yet consumed.
- JavaScript/TypeScript, Java and Rust have archetypes and configuration but no language-specific diagnostic parsers yet.
- Configuration is user-local. Project-level shared config/team policy and a config migration command are not implemented.
- stdout/stderr capture remains bounded at 64 KiB per stream by default; very large logs may require a future configurable CLI limit.

## 11. Follow-up work

- [ ] Run and pass the complete Node 22/24 × Ubuntu/Windows CI matrix.
- [ ] Add pytest JUnit XML parsing and mypy JSON if those formats are used by target projects.
- [ ] Add JavaScript/TypeScript, Java and Rust diagnostic adapters using the same contract.
- [ ] Add project-level config layering and profile export/import.
- [ ] Add process descendant/grandchild integration tests to extend the M1 supervisor coverage.
- [ ] Commit a generated pnpm-lock.yaml for reproducible local installs; CI currently shares one generated lockfile per workflow run.
