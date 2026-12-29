```text
 ____              ____              _
| __ ) _   _  __ _| __ )  __ _ _ __ | |_ ___ _ __
|  _ \| | | |/ _` |  _ \ / _` | '_ \| __/ _ \ '__|
| |_) | |_| | (_| | |_) | (_| | | | | ||  __/ |
|____/ \__,_|\__, |____/ \__,_|_| |_|\__\___|_|
             |___/
```

# BugBanter

> **A local-first, language-agnostic developer diagnostics companion that turns tooling and programming errors into clear, evidence-based explanations delivered with customizable humour.**

**Status:** Early active implementation (Core pipeline, schema v1.0, shell command-not-found adapter, personality engine, renderers, and `bugbanter run` implemented; workspace dependency install and test execution pending) | **License:** MIT | **Runtime:** Node.js `>=22.0.0` | **Workspace:** pnpm `>=12.31.0` + Turborepo

[Overview](#overview) | [Why BugBanter Exists](#why-bugbanter-exists) | [How It Works](#how-it-works) | [Personalities and Tone](#personalities-and-tone) | [CLI Usage](#cli-usage) | [Current Status](#current-status) | [Workspace Layout](#workspace-layout) | [Setup](#setup) | [Roadmap](#roadmap) | [Contributing](#contributing)

---

## Overview

BugBanter observes errors emitted by shells, compilers, runtimes, linters, test runners, language servers, IDEs, and CI systems, normalizes them into a single versioned diagnostic schema, and presents accurate technical explanations alongside optional, configurable humour.

Unlike novelty scripts that swap error strings for jokes, BugBanter treats **correctness as authoritative** and **humour strictly as a presentation layer**. It wraps or observes your existing tools without modifying source files, hiding native compiler output, altering exit codes, or requiring a cloud account, network connection, or LLM.

---

## Why BugBanter Exists

Developer error messages are built for precision, not readability or sanity during hour six of debugging. Existing attempts to make tooling friendlier usually fall into one of two traps:

1. **Toy string-replacers** that attach a random joke to the wrong error, swallow stdout/stderr, or break exit codes and CI scripts.
2. **Opaque cloud wrappers** that ship private source code to a remote service just to explain a typo or a missing command.

BugBanter was created around a stricter set of principles to solve both problems at once:

| Principle | What It Means in Practice |
| :--- | :--- |
| **Correctness before comedy** | Technical diagnostics are authoritative. A joke matched to the wrong error is treated as a defect. |
| **Preserve native behaviour** | Never suppress, alter, or falsify native stdout, stderr, exit codes, signals, stdin forwarding, or process semantics. |
| **Local-first and offline-first** | Core analysis, classification, personality selection, and rendering run completely offline with no account or telemetry. |
| **Language-neutral core** | Source-specific parsing lives inside isolated adapters; the core pipeline operates exclusively on canonical `DiagnosticEvent` records. |
| **Evidence-based suggestions** | Never fabricate fixes, diagnostic codes, file locations, or confidence scores. Unknown fields stay explicitly unknown. |
| **Respectful humour** | Roast the code, the typo, or the toolchain—never a person's identity, protected characteristics, or well-being. |
| **Useful under pressure** | Quiet mode, roast level `0` (professional only), machine-readable JSON output, and automatic safeguards for serious issues are first-class features. |

---

## How It Works

BugBanter separates ingestion, normalization, reasoning, humour, and rendering into explicit, testable stages:

```mermaid
flowchart LR
    A["Source Tool / Process"] --> B["Adapter / Parser"]
    B --> C["Canonical Diagnostic (v1.0)"]
    C --> D["Core Pipeline & Registry"]
    D --> E["Classifier & Evidence"]
    E --> F["Personality Engine"]
    F --> G["Renderer (Terminal / JSON)"]
    G --> H["Output (stderr / stdout)"]
```

### Stage-by-Stage Flow

1. **Process supervision (`@bugbanter/cli`)**
   Spawns executables directly with `shell: false` and separate argument arrays. `stdout` and `stderr` stream straight through in real time, `stdin` and `SIGINT`/`SIGTERM` signals are forwarded, non-interactive POSIX commands run in a dedicated process group, Windows termination uses `taskkill /T`, and a bounded buffer (64 KiB cap) retains stderr only for post-exit diagnostic inspection. Output streams use `pipe()` so writable backpressure pauses the child stream instead of accumulating unbounded chunks. By default, even from a TTY, stdout/stderr remain piped and observable while stdin is forwarded. Use `--interactive` for full terminal inheritance by TUI programs; in that mode output is not captured for diagnostic analysis.
2. **Adapter detection and parsing (`@bugbanter/adapters`)**
   Registered adapters inspect the captured output and process context (command, exit code, signal, stream). Where available, adapters prefer native structured formats (compiler APIs, LSP, SARIF, JSON, ASTs) over narrow, tested text parsers.
3. **Canonical schema validation (`@bugbanter/diagnostic-schema`)**
   Every adapter output is validated at runtime with Zod against schema version `1.0`. Events carry a stable SHA-256 fingerprint, timestamp, source metadata, original unedited message/code, severity, normalized category, optional location/snippet, evidence-backed suggestions, classification confidence/provenance, and forward-compatible unknown top-level fields.
4. **Pipeline orchestration and error boundaries (`@bugbanter/core`)**
   `DiagnosticPipeline` executes registered adapters inside isolated error boundaries for `detect()`, `parse()`, schema validation, and lifecycle listeners. A faulty adapter emits a structured `PipelineError` instead of crashing the run or hiding diagnostics from other adapters. Duplicate fingerprints are filtered out automatically.
5. **Tone safety and personality selection (`@bugbanter/personality`)**
   `PersonalityEngine` chooses a validated template matching the selected personality, category, locale, roast level, and available variables. Serious `security` diagnostics and low-confidence classifications (`< 0.6`) automatically downgrade to roast level `0` (professional explanation only). A session-scoped `RepetitionTracker` avoids repeating lines, and deterministic selection is available via `--deterministic`.
6. **Safe rendering (`@bugbanter/renderer`)**
   Control characters are stripped from untrusted diagnostic text and interpolated variables before output. Terminal rendering respects TTY status, `NO_COLOR`, `--no-color`, `--quiet`, and terminal width; JSON rendering emits the full validated event paired with the structured personality response.

### Output Integrity

When a command fails, native output is always preserved verbatim. BugBanter appends its diagnostic block to `stderr` after the child process exits so piped `stdout` remains completely clean for downstream tools.

Example terminal output (plain mode / `--no-color`):

```text
foo: command not found
[BugBanter] build-shell-config (error)
  "foo" is not on your PATH. Bold strategy trying to run it anyway.
  Why: Verify that "foo" is spelled correctly and available on your PATH.
```

Example quiet mode (`--quiet`, roast level suppressed):

```text
foo: command not found
[BugBanter] build-shell-config (error)
  Why: Verify that "foo" is spelled correctly and available on your PATH.
```

Example JSON output (`--format json`, formatted here for readability):

```json
{
  "schemaVersion": "1.0",
  "diagnostic": {
    "schemaVersion": "1.0",
    "id": "shell-cnf:unknown:<digest>:<timestamp>",
    "fingerprint": "shell-cnf:unknown:<digest>",
    "timestamp": "2026-12-29T09:15:00.000Z",
    "source": {
      "adapter": "shell-command-not-found",
      "sourceKind": "shell",
      "toolName": "shell",
      "ecosystem": "shell"
    },
    "original": {
      "message": "spawn foo ENOENT",
      "code": "ENOENT"
    },
    "severity": "error",
    "category": "build-shell-config",
    "related": [],
    "suggestions": [
      {
        "description": "Verify that \"foo\" is spelled correctly and available on your PATH.",
        "confidence": 0.9,
        "provenance": "rule"
      }
    ],
    "classification": {
      "confidence": 0.98,
      "provenance": "native-code"
    },
    "raw": {
      "missingCommand": "foo",
      "shell": "unknown",
      "exitCode": 127
    }
  },
  "response": {
    "personality": "sarcastic",
    "requestedRoastLevel": 1,
    "effectiveRoastLevel": 1,
    "downgraded": false,
    "templateId": "sarcastic-shell-1",
    "banter": "The shell looked for \"foo\" and returned empty-handed.",
    "explanation": "Verify that \"foo\" is spelled correctly and available on your PATH."
  }
}
```

---

## Personalities and Tone

Personality logic is completely decoupled from error detection and classification. Templates are Zod-validated, locale-aware, and checked for required variables so missing values never produce broken strings.

### Built-in Personalities

| ID | Tone | Description |
| :--- | :--- | :--- |
| `professor` | Educational, dry | Explains what went wrong like an unimpressed lecturer. |
| `sarcastic` | Concise, deadpan | Default voice; brief, pointed commentary paired with the fix. |
| `angry` | Dramatic, non-abusive | Exasperated terminal energy aimed strictly at the command or code. |
| `dark` | Absurd, cynical | Dry gallows humour while remaining respectful and constructive. |
| `mentor` | Supportive, playful | Light encouragement aimed at getting you unstuck quickly. |

### Roast Levels

| Level | Mode | Behaviour |
| :---: | :--- | :--- |
| `0` | Professional | Technical explanation only; no banter emitted. |
| `1` | Gentle | Mild, understated humour (default). |
| `2` | Sarcastic | Pointed dry remarks alongside the authoritative explanation. |
| `3` | Dramatic | Exaggerated commentary aimed at the tooling situation. |

### Automatic Safeguards

- `security` category diagnostics always downgrade to roast level `0`.
- Diagnostics with classification confidence below `0.6` automatically downgrade to roast level `0`.
- Untrusted strings (command names, paths, tool messages) have terminal control characters stripped prior to interpolation and display.

---

## CLI Usage

Only `bugbanter run` is currently implemented. Future commands listed in the roadmap are intentionally not stubbed.

```text
bugbanter run [options] <command> [args...]
```

### Options

| Option | Default | Description |
| :--- | :--- | :--- |
| `--personality <id>` | Language default; otherwise `sarcastic` | Override the response voice: `professor`, `sarcastic`, `angry`, `dark`, or `mentor`. |
| `--roast-level <level>` | Language default; otherwise `1` | Override humour intensity: `0` (professional), `1` (gentle), `2` (sarcastic), or `3` (dramatic). |
| `--format <format>` | `terminal` | Output format: `terminal` or `json`. |
| `--quiet` | `false` | Suppress banter and print authoritative explanations only. |
| `--no-color` | auto | Disable ANSI styling in terminal diagnostic output (also respects `NO_COLOR` and non-TTY streams). |
| `--deterministic` | `false` | Select templates deterministically from the diagnostic fingerprint. |
| `--language <language>` | inferred | Force language inference: python, javascript, typescript, java or rust. |
| `--archetype <id>` | language default | Override the developer debugging lens for this run. |
| `--interactive` | `false` | Inherit the terminal for full-screen TUI programs; disables post-process diagnostic capture. |

### Examples

```bash
# Run a command with default settings (sarcastic, roast level 1)
bugbanter run -- my-missing-tool

# Educational tone with stronger sarcasm
bugbanter run --personality professor --roast-level 2 -- my-missing-tool

# Quiet, uncoloured output suitable for logs or high-stress debugging
bugbanter run --quiet --no-color -- my-missing-tool

# Machine-readable JSON diagnostics while keeping stdout untouched
bugbanter run --format json -- node script.js --flag
```

### Currently Supported Diagnostics

- **Python diagnostics:** CPython tracebacks, syntax caret spans, chained exceptions, ExceptionGroup, IPython frames, warnings, fatal reports, pytest/unittest, Ruff full/concise/JSON, Flake8/Pylint text, Pylint JSON, mypy text, Pyright text/JSON and pip/uv resolution output. See [Python diagnostics](./docs/python-diagnostics.md).
- **Shell command-not-found:** bash, sh/dash/ash, zsh, fish, PowerShell, cmd.exe and native spawn ENOENT. An arbitrary exit code 127 is not enough to classify a missing command.

### Language-aware developer personas

Built-in debugging archetypes are available for Python (Pythonic Pragmatist), JavaScript/TypeScript (Async Detective), Java (JVM Architect) and Rust (Ownership Coach). Archetype, personality voice and roast level are independent, and user overrides are stored in a validated YAML configuration file. See [language personas](./docs/language-personas.md).

~~~bash
bugbanter persona list
bugbanter persona show python
bugbanter persona set python pythonic-pragmatist --personality mentor --roast-level 1
bugbanter persona reset python
~~~

## Current Status

This table reflects what actually exists in source code today versus what remains planned:

| Area | Package / App | Status | Notes |
| :--- | :--- | :--- | :--- |
| Canonical schema v1.0 | `@bugbanter/diagnostic-schema` | Implemented | Zod schemas, validation helpers, unit tests |
| Adapter contract | `@bugbanter/adapter-contract` | Implemented | Single shared async-capable input/context/adapter contract for core, adapters, and CLI composition |
| Python diagnostic adapter | `@bugbanter/adapters` | Implemented | Traceback/runtime, linter, type checker, test-runner and package-manager text/JSON parsing; source locations, confidence and suggestions |
| Language personas | `@bugbanter/personality` | Implemented | Python, JavaScript/TypeScript, Java and Rust archetype defaults, independently configurable voice and roast level |
| User configuration | `@bugbanter/configuration` | Implemented | Validated atomic YAML preferences and persona CLI commands |
| Core pipeline & registry | `@bugbanter/core` | Implemented | Error boundaries, async adapter detection/parsing, lifecycle events, fingerprint deduplication, unit tests |
| Shell command-not-found | `@bugbanter/adapters` | Implemented | Bash, sh, zsh, fish, PowerShell, cmd.exe, direct-spawn `ENOENT`, unit tests; arbitrary exit code `127` is not misclassified |
| Personality engine | `@bugbanter/personality` | Implemented | 5 personalities, roast levels `0`–`3`, tone downgrades, repetition tracker, unit tests |
| Renderers | `@bugbanter/renderer` | Implemented | Terminal and JSON renderers, wrapping, sanitization, unit tests |
| CLI process supervisor | `@bugbanter/cli` | Partial | `bugbanter run`, language inference, persona overrides, injected adapters, bounded stdout/stderr capture, cancellation and process-tree termination |
| Additional language parsers | `@bugbanter/adapters` | Planned | JavaScript/TypeScript, Java, Rust, C/C++, Go and additional ecosystems; the JS/TS, Java and Rust persona defaults are ready |
| Rule engine & intelligence | `@bugbanter/rules`, `@bugbanter/intelligence` | Planned | Deterministic rules, AST/scope context, typo analysis |
| Configuration & storage | `@bugbanter/configuration`, `@bugbanter/storage` | Partial | Versioned user-level YAML persona preferences with atomic writes; project config and opt-in local SQLite history remain planned |
| Shell hooks | `@bugbanter/shell-integrations` | Planned | Opt-in, reversible Bash, zsh, fish, and PowerShell hooks |
| VS Code extension & daemon | `apps/vscode-extension`, `apps/daemon` | Planned | Editor observer/panel and optional local session daemon |

> **Verification note:** Milestone 1 passed the Node.js 22/24 × Ubuntu/Windows CI matrix. Milestone 2's PR validation passed on Node.js 22/24 × Ubuntu/Windows; a follow-up hardens standalone compile-time syntax errors, persona override merging and CLI error output. The CI resolver now commits the initial `pnpm-lock.yaml` to same-repository PR branches and verifies it in frozen mode on later runs. Fork PRs remain read-only and use the same-run lockfile artifact. See [`docs/implementation-log/INDEX.md`](./docs/implementation-log/INDEX.md) for the implementation record.

---

## Workspace Layout

```text
bugbanter/
|-- apps/
|   |-- cli/                 # bugbanter CLI and process supervisor
|   |-- daemon/              # Optional local session service (planned)
|   `-- vscode-extension/    # VS Code integration (planned)
|-- packages/
|   |-- diagnostic-schema/   # Versioned canonical diagnostic model (Zod)
|   |-- core/                # Pipeline, adapter registry, lifecycle, errors
|   |-- adapters/            # Source-specific diagnostic adapters
|   |-- personality/         # Templates, tone safeguards, repetition tracking
|   |-- renderer/            # Terminal and JSON output renderers
|   |-- classifier/          # Category & confidence handling (planned)
|   |-- intelligence/        # Context analysis & suggestions (planned)
|   |-- parsers/             # SARIF, LSP, JSON, Tree-sitter parsers (planned)
|   |-- rules/               # Rule engine and built-in rules (planned)
|   |-- templates/           # Externalized locale & message packs (planned)
|   |-- configuration/       # Config parsing & validation (planned)
|   |-- shell-integrations/  # Opt-in shell hooks (planned)
|   |-- plugin-sdk/          # Public plugin contracts (planned)
|   |-- storage/             # Opt-in local SQLite history (planned)
|   `-- shared/              # Common low-level utilities (planned)
|-- fixtures/                # Language-specific diagnostic fixtures
|-- integrations/            # Git, GitHub Actions, generic CI (planned)
|-- examples/                # Custom adapter, rule, personality examples
|-- tests/                   # Cross-package, contract, golden test suites
`-- docs/                    # Architecture guides and implementation logs
```

---

## Setup

### Prerequisites

- **Node.js** `>=22.0.0`
- **pnpm** `>=12.31.0`

### Install and Verify

```bash
# Install workspace dependencies and generate pnpm-lock.yaml
pnpm install

# Run workspace checks via Turborepo
pnpm typecheck
pnpm build
pnpm test
pnpm lint

# Format the repository with Prettier
pnpm format
```

### Technical Stack

| Concern | Technology |
| :--- | :--- |
| Language | TypeScript (strict mode, `NodeNext` ESM) |
| Runtime | Node.js `>=22.0.0` |
| Monorepo | pnpm workspaces + Turborepo |
| Runtime validation | Zod v4 |
| CLI framework | Commander v15 |
| Terminal colour | picocolors |
| Testing | Vitest v4 |
| Formatting | Prettier v3 |

---

## Roadmap

Work proceeds in small, complete, tested vertical slices rather than broad stubs:

<details>
<summary>View implementation sequence</summary>

1. **Repository foundation and schema** — Pinned workspace dependencies, canonical diagnostic schema v1.0, build/lint alignment.
2. **Core slice and CLI supervisor** — Pipeline, registry, shell command-not-found adapter, personality engine, renderers, `bugbanter run`.
3. **Workspace install verification** — Generate `pnpm-lock.yaml`, run `typecheck`, `build`, `test`, and `lint`, resolve any strict compiler or dependency issues.
4. **Python adapter** — Real runtime and syntax diagnostics tested against `fixtures/python/`.
5. **JavaScript and TypeScript adapters** — Structured runtime and `tsc` compiler diagnostics.
6. **Additional compilers** — Rust/Cargo, C/C++ (GCC/Clang), Go, Java, followed by other ecosystems.
7. **Intelligence and rule engine** — Deterministic rules, source/AST context, calibrated typo suggestions.
8. **Configuration, history, and CLI commands** — `init`, `analyze`, `explain`, `config`, `history`, `rules`, `doctor`, and opt-in `shell` integration.
9. **Editor and CI integrations** — VS Code extension consuming existing editor diagnostics, Git/CI integrations, and plugin SDK.
10. **Optional extensions** — Local session daemon, custom template packs, and strictly opt-in AI explanations.

</details>

---

## Contributing and AI Coding Agents

- **Implementation logs:** Every completed engineering task records a dated summary in [`docs/implementation-log/`](./docs/implementation-log/INDEX.md) documenting concrete changes, test results, limitations, and next steps.
- **Contributing:** See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md).
- **AI coding agents:** Read [`AGENTS.md`](./AGENTS.md) before modifying files. It defines the architecture boundaries, no-placeholder policy, process-integrity rules, testing workflow, and mandatory implementation summary format.

---

## License

Licensed under the [MIT License](./LICENSE).
