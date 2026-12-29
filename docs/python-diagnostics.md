# Python diagnostic adapter

This document describes the Python diagnostics shipped in Milestone 2. The adapter analyses output emitted by the command BugBanter already ran. It does not import application modules, inspect source files on disk, run additional package-manager commands, or apply fixes.

## Supported input families

| Emitter | Supported format | Extracted fields |
|---|---|---|
| CPython | Standard traceback | Exception class/message, ordered frames, innermost frame and source line |
| CPython | SyntaxError / IndentationError / TabError | File, line, caret start/end and source line |
| CPython | Chained exceptions | Separate events connected through causal related metadata |
| CPython 3.11+ | ExceptionGroup / BaseExceptionGroup | One event per visible leaf exception and group metadata |
| IPython | Cell In[n], line n | Notebook cell location |
| CPython | Warnings | Warning class, file, line and message |
| CPython / faulthandler | Fatal Python error records | Fatal severity, traceback text and best available file/line |
| pytest | FAILED / ERROR summary and collection errors | Test node ID, test file and failure kind |
| unittest | FAIL / ERROR test summaries | Test ID and failure kind |
| Ruff | Full, concise and JSON output | Rule, message, filename, line/column and fix metadata |
| Flake8 | Standard text output | Rule, message and file/line/column |
| Pylint | Text and JSON output | Message ID/symbol, severity, message and file/line/column |
| mypy | Standard text output | Error code, severity, message and optional line/column |
| Pyright | Text and JSON output | Rule, severity, message and source range |
| pip / uv | Dependency-resolution messages | Unsatisfied requirement and conflict evidence |

Unsupported or malformed records are ignored rather than guessed. The adapter does not yet parse pytest JUnit XML, mypy JSON, Flake8 JSON, arbitrary third-party plugin formats, or IDE/LSP streams.

## Parsing pipeline

The Python adapter is composed from three focused modules:

- common.ts owns exception taxonomy, terminal-sequence stripping, evidence suggestions, confidence, fingerprinting and canonical DiagnosticEvent creation.
- traceback.ts parses interpreter frames, syntax spans, chained traceback sections, ExceptionGroup leaves and IPython cell frames.
- tooling.ts identifies Python command-line tools and parses linter, type-checker, test-runner and package-manager diagnostics.

The exported pythonDiagnosticAdapter implements the shared async-capable DiagnosticAdapterContract. Detection is evidence-based; parse returns canonical events and the core pipeline remains responsible for schema validation and cross-adapter fingerprint deduplication.

### Tool identity

Tool identification uses both invocation context and output evidence. A direct command such as ruff, pytest, mypy, pyright, pylint or pip is preferred. Module execution is recognised, including python -m pytest and python -m pip. If a wrapper is used, a distinctive output signature can identify the underlying tool. The wrapper does not need to be renamed to the tool it launches.

### Traceback frames and locations

A standard Python traceback contributes every frame, not only the final exception line. The last frame is the default primary location because it is commonly the frame where the exception surfaced. Frame metadata is retained in raw.frames. The source line that follows a frame is copied only when it exists in the captured output.

SyntaxError and related parser exceptions may include a code line and a caret or tilde span. The adapter converts that visible span into one-based columns. The caret is a parser location, not an assertion that the root cause is always exactly at that character. The suggestion also asks the developer to inspect the statement immediately before it.

The parser also recognizes standalone compile-time output such as `python -m py_compile` or `python -m compileall`, where CPython prints a `File "...", line N` frame and a `SyntaxError` / `IndentationError` / `TabError` without a `Traceback (most recent call last)` header. These records are only promoted when the source frame and syntax exception evidence are both present; unrelated text containing the word "SyntaxError" is not enough.

The parser recognises:
- CPython File frames with line numbers and optional function names.
- IPython Cell In[n] frames.
- ANSI CSI, OSC and single-character terminal escape removal.
- Multiple traceback sections in one stream.
- ExceptionGroup leaf exceptions and the group summary.
- Chained cause/context sections, with the prior exception attached to the downstream event as related evidence.

Captured source snippets are never read from the filesystem. A snippet only appears when the process itself printed it.

### Exception taxonomy

| Exception family | Category | Investigation focus |
|---|---|---|
| SyntaxError, IndentationError, TabError | syntax | Delimiters, indentation, block structure and parser caret |
| NameError, UnboundLocalError | undefined-symbol | Spelling, scope, definition order and function-local assignment rules |
| ModuleNotFoundError, ImportError | missing-dependency | Interpreter/environment, import-vs-distribution name, package availability and circular imports |
| TypeError, AttributeError | type-mismatch | Runtime value type, call signature, None handling and object contract |
| KeyError, IndexError, ValueError, ZeroDivisionError | runtime-exception / logic | Mapping membership, index boundaries, value domain and denominator |
| FileNotFoundError, PermissionError | runtime-exception | Current working directory, path semantics, permissions and resource lifecycle |
| RecursionError, MemoryError | runtime-exception | Base cases, cyclic structures, intermediate allocations and peak memory |
| asyncio/task cancellation evidence | async-concurrency | Event-loop ownership, coroutine scheduling, awaiting, cancellation and cleanup |
| AssertionError | logic | Expected/actual state and the invariant protected by the assertion |
| pytest/unittest failure records | test-failure | Failing test ID and underlying assertion/exception evidence |
| pip/uv resolver records | missing-dependency | Version constraints, interpreter/platform compatibility and package index |

The adapter emits evidence-backed suggestions for common cases. For example:
- NameError suggests checking spelling, scope and definition order.
- UnboundLocalError explains function-local assignment rules and recommends explicit data flow over global state.
- ModuleNotFoundError recommends verifying the active interpreter and the mapping between import name and distribution name.
- TypeError/AttributeError recommends inspecting the runtime receiver/operand and the contract at the call boundary.
- FileNotFoundError distinguishes process working directory from the source file's directory.
- asyncio errors focus on loop ownership, missing awaits, task lifecycle and cancellation cleanup.
- MemoryError recommends measuring peak allocations and processing large input incrementally.
- Security/low-confidence tone safeguards remain applied by the existing PersonalityEngine.

Suggestions are explanatory and non-executable. No repair is applied automatically.

## Tool-specific parsing notes

### Ruff

The adapter recognises the default multi-line full report, concise file/line/column lines and JSON diagnostic arrays. It preserves code, message, location and the optional fix object as evidence. A proposed fix is not applied and is not treated as proof that the fix is safe in the project's context.

### Flake8 and Pylint

Flake8 standard concise output is parsed using file, line, column, code and message. Pylint text reports preserve symbolic names and message IDs. Pylint JSON records preserve the symbol/module/object fields and convert its zero-based column to one-based coordinates.

### mypy and Pyright

mypy text diagnostics preserve optional error codes such as assignment, arg-type and return-value. Pyright text records and JSON generalDiagnostics are accepted. Pyright JSON positions are zero-based and converted to one-based schema positions.

### pytest and unittest

pytest short summary rows produce one test-failure event per test ID, and collection errors are recognised separately. A traceback emitted by the test run may additionally create a runtime exception event. These are different pieces of evidence: the test summary identifies the failing test; the traceback identifies the exception frame. unittest FAIL/ERROR summary entries preserve the test ID.

### pip and uv

Common no-matching-distribution and dependency-resolution-conflict messages are categorised as missing-dependency. The adapter deliberately does not prescribe a version upgrade without knowing the project's supported Python range, OS, architecture, package index and transitive constraints.

## Output capture and truncation

The CLI forwards stdout and stderr and independently captures each stream using a bounded collector. The default capture limit is currently 64 KiB per stream. The Python adapter receives the stream name and truncation flag. If the capture was truncated, it reduces classification confidence and emits a note warning that frames or exception-chain context may be missing.

Interactive TTY mode inherits terminal streams and bypasses post-process analysis. Use normal observed mode for Python applications and linters; use --interactive only for full-screen TUIs.

## Examples

~~~bash
bugbanter run -- python app.py
bugbanter run -- python -m pytest -q
bugbanter run -- ruff check .
bugbanter run -- mypy src
bugbanter run -- pyright --outputjson
bugbanter run --format json -- python -m pytest -q
~~~

## Current boundaries

This adapter is intentionally a text/JSON output adapter, not a Python AST/type-checking engine. It does not infer hidden values from source code, parse every third-party traceback theme, or consume every reporter format. In particular, Pytest JUnit XML, mypy JSON, Flake8 JSON, arbitrary plugin JSON and IDE/LSP diagnostic streams remain future work. When an output format is unsupported, the adapter leaves it unclassified and preserves the original child output.
