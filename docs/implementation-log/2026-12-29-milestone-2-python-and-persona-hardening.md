# Milestone 2 Follow-up: Python Parser and Persona Configuration Hardening

- **Date:** 2026-12-29
- **Branch:** `milestone-2a/python-diagnostics-hardening`
- **Parent implementation:** Milestone 2 merged through [PR #7](https://github.com/ayanalamMOON/bugbanter/pull/7)
- **Scope:** Standalone Python syntax diagnostics, exception taxonomy, persistent persona updates, CLI error output and regression coverage

## 1. Context

Milestone 2 had already been implemented and merged into `main` through PR #7 when this audit began. The merged implementation added the Python adapter, language-specific developer archetypes, user-level YAML configuration, CLI persona management and documentation. Its pull-request CI run completed successfully.

The follow-up audit focused on behaviours that were either missing from the original tests or contradicted the documented configuration semantics. The changes below extend the merged implementation rather than creating a duplicate Python adapter.

## 2. Implementation changes

### Standalone compile-time syntax errors

- Added a dedicated parser for CPython compile-time output that does not contain a `Traceback (most recent call last)` header.
- Recognizes a nearby `File "...", line N` or IPython `Cell In[N]` frame followed by `SyntaxError`, `IndentationError` or `TabError`.
- Reuses the existing caret/tilde span extraction and one-based source-location model.
- Excludes lines already inside a parsed traceback range, avoiding duplicate diagnostics.
- Tightened adapter detection so the standalone path requires both source-frame evidence and a syntax exception line.

This covers common compiler output from `python -m py_compile` / `python -m compileall`, in addition to runtime tracebacks.

### Python exception taxonomy

- Classified `AttributeError` with `TypeError` as a type-contract failure (`type-mismatch`).
- Added a regression test for a `NoneType` attribute access error.
- Corrected the previous exception-chain block join to use actual newline characters when checking causal connector text.

### Persistent persona configuration

- Changed `setLanguagePersonaConfig()` to merge the provided fields with the existing language profile.
- Updating an archetype alone now preserves the saved personality and roast level.
- Updating the personality or roast level alone likewise preserves the other configured fields.
- Reset remains scoped to the selected language only.

This aligns the configuration behaviour with the documented promise that archetype, voice and roast intensity are independent settings.

### CLI error output

- Corrected two escaped newline sequences in `apps/cli/src/commands/run.ts` so spawn and adapter-pipeline errors end with actual newline characters instead of the literal text `\n`.
- Added a CLI-level test using a deliberately failing adapter detector to verify the emitted error line.

### Documentation

- Expanded the Python diagnostics guide to explain headerless compile-time syntax errors and the evidence required to classify them.
- Updated the README to mark user-level configuration as partially implemented and to distinguish it from the still-planned project-level configuration and SQLite history.
- Updated the implementation index with this follow-up.

## 3. Files modified

| File | Change |
|---|---|
| `packages/adapters/src/python/traceback.ts` | Parse standalone CPython syntax/indentation error records outside traceback sections; use actual newline joining for exception-chain connector checks |
| `packages/adapters/src/python/tooling.ts` | Detect standalone syntax errors only when frame and exception evidence are both present |
| `packages/adapters/src/python/common.ts` | Categorize `AttributeError` as `type-mismatch` |
| `packages/adapters/src/python/index.test.ts` | Add standalone SyntaxError, IndentationError, no-duplication and AttributeError regression tests |
| `packages/configuration/src/index.ts` | Merge individual persona updates with existing per-language preferences |
| `packages/configuration/src/index.test.ts` | Verify archetype changes retain independently configured voice/roast settings |
| `apps/cli/src/commands/run.ts` | Fix literal escaped newline output in spawn/pipeline error messages |
| `apps/cli/src/commands/run.test.ts` | Verify adapter failure output uses a real newline |
| `docs/python-diagnostics.md` | Document standalone compile-time syntax output |
| `README.md` | Correct configuration implementation status and validation note |
| `docs/implementation-log/INDEX.md` | Index this follow-up report |

## 4. Regression tests

- A standalone `SyntaxError` with CPython source frame and caret is detected and reports its source span.
- A standalone `IndentationError` is detected without a traceback header.
- A `SyntaxError` already inside a traceback is not emitted twice.
- `AttributeError` is categorized as `type-mismatch`.
- Updating a Python archetype while a custom voice and roast level are saved preserves those settings.
- A failing adapter detector writes a newline-terminated CLI error rather than a literal backslash-n suffix.

## 5. Validation

- **Milestone 2 PR #7:** GitHub Actions CI completed successfully on its PR head, across Node.js 22/24 and Ubuntu/Windows.
- **This follow-up branch:** CI validation is pending when this summary is created. No passing lint/typecheck/test/build result is claimed until the follow-up PR run completes.

## 6. Explicit boundaries retained

- Python adapter support is broad but not exhaustive. pytest JUnit XML, mypy JSON, Flake8 JSON, arbitrary plugin reporters and IDE/LSP streams remain unsupported.
- The other language parsers (JavaScript/TypeScript, Java, Rust) remain future work. Their archetypes and manual configuration defaults are available now.
- Configuration is user-level YAML. Project-level shared configuration/team policy, export/import and SQLite history are not part of this milestone.
- Python diagnostics remain text/JSON output parsing, not a full AST/static type-checking engine.
- Suggestions are explanatory and never automatically execute commands or modify source files.

## 7. Follow-up work

- [ ] Pass the follow-up Node 22/24 × Ubuntu/Windows CI matrix.
- [ ] Add additional fixture coverage from real py_compile / compileall and IPython output.
- [ ] Consider pytest JUnit XML and mypy JSON after confirming the desired reporter contracts.
- [ ] Implement JavaScript/TypeScript, Java and Rust diagnostic parsers in their planned milestones.
- [ ] Add project-level configuration layering and profile import/export.
