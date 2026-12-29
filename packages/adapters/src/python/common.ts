import { createHash } from "node:crypto";

import {
  validateDiagnosticEvent,
  type DiagnosticEvent,
  type DiagnosticLocation,
  type EvidenceSuggestion,
  type Severity,
} from "@bugbanter/diagnostic-schema";

import type { AdapterContext } from "../api/index.js";

export type PythonTool =
  | "python"
  | "pytest"
  | "unittest"
  | "ruff"
  | "flake8"
  | "pylint"
  | "mypy"
  | "pyright"
  | "pip"
  | "uv";

export interface PythonDiagnosticParams {
  readonly tool: PythonTool;
  readonly message: string;
  readonly code?: string;
  readonly exceptionType?: string;
  readonly severity?: Severity;
  readonly category?: DiagnosticEvent["category"];
  readonly location?: DiagnosticLocation;
  readonly sourceSnippet?: string;
  readonly stackTrace?: string;
  readonly related?: DiagnosticEvent["related"];
  readonly confidence?: number;
  readonly ruleId?: string;
  readonly testId?: string;
  readonly raw?: Record<string, unknown>;
}

export function stripPythonTerminalEscapes(value: string): string {
  // CSI, OSC, and single-character escape sequences can be emitted by pytest,
  // rich tracebacks, and color-enabled Python tooling.
  /* eslint-disable no-control-regex */
  return value
    .replace(/\u001B\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\u001B\][^\u0007]*(?:\u0007|\u001B\\)/g, "")
    .replace(/\u001B[@-_]/g, "");
  /* eslint-enable no-control-regex */
}

export function normalizePythonExceptionName(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  return value.split(".").at(-1);
}

export function categoryForPythonException(
  exceptionType: string | undefined,
  message: string,
  tool: PythonTool,
): DiagnosticEvent["category"] {
  const type = normalizePythonExceptionName(exceptionType) ?? "";
  const lower = message.toLowerCase();

  if (tool === "pytest" || tool === "unittest") {
    return "test-failure";
  }
  if (
    /asyncio|event loop|coroutine|awaited|await expression|task was destroyed|cancellederror|cancelled task/.test(
      `${type.toLowerCase()} ${lower}`,
    )
  ) {
    return "async-concurrency";
  }
  if (/^(?:SyntaxError|IndentationError|TabError)$/.test(type)) {
    return "syntax";
  }
  if (/^(?:ModuleNotFoundError|ImportError|PackageNotFoundError)$/.test(type)) {
    return "missing-dependency";
  }
  if (/^(?:NameError|UnboundLocalError)$/.test(type)) {
    return "undefined-symbol";
  }
  if (/^(?:TypeError|AttributeError)$/.test(type)) {
    return "type-mismatch";
  }
  if (type === "AssertionError") {
    return "logic";
  }
  if (/^(?:mypy|pyright)$/.test(tool)) {
    return /cannot find implementation|cannot find module|import could not be resolved/.test(lower)
      ? "missing-dependency"
      : /name .* is not defined|is not defined/.test(lower)
        ? "undefined-symbol"
        : "type-mismatch";
  }
  if (/^(?:ruff|flake8|pylint)$/.test(tool)) {
    return /undefined name|undefined-variable|undefined name/.test(lower)
      ? "undefined-symbol"
      : "syntax";
  }
  if (/^(?:pip|uv)$/.test(tool)) {
    return "missing-dependency";
  }
  return "runtime-exception";
}

export function suggestionsForPythonDiagnostic(
  exceptionType: string | undefined,
  message: string,
  category: DiagnosticEvent["category"],
): EvidenceSuggestion[] {
  const type = normalizePythonExceptionName(exceptionType) ?? "";
  const lower = message.toLowerCase();
  const suggestions: EvidenceSuggestion[] = [];
  const add = (description: string, confidence = 0.78): void => {
    suggestions.push({
      description,
      confidence,
      provenance: "rule",
    });
  };

  switch (type) {
    case "SyntaxError":
    case "IndentationError":
    case "TabError":
      add("Start at the reported line and column. Check the preceding expression, delimiter balance, indentation level, and whether a block header ends with a colon.");
      add("Treat the caret as the parser's detection point, not always the location of the missing token. Inspect the statement immediately before it as well.");
      break;
    case "NameError":
      add("Check the exact spelling and capitalization of the name, then verify that it is defined before this code path executes and is in the current scope.");
      add("If the name should come from another module, verify the import and the active Python environment rather than adding a global variable blindly.");
      break;
    case "UnboundLocalError":
      add("Inspect assignments to this name inside the function. An assignment anywhere in a function makes the name local unless declared otherwise; initialize it or restructure the scope.");
      add("For shared state, prefer returning a value or passing it as an argument over introducing global or nonlocal state.");
      break;
    case "ModuleNotFoundError":
    case "ImportError":
    case "PackageNotFoundError":
      if (/partially initialized module|circular import/.test(lower)) {
        add("This resembles a circular import. Move shared definitions into a lower-level module and avoid importing a module while it is still being initialized.");
      } else {
        add("Confirm which interpreter is running the command, then inspect that interpreter's environment with `python -m pip show <distribution>` or `python -m pip list`.");
        add("Do not assume the import name equals the package's distribution name. Check the package documentation for the correct installation name and supported Python version.");
        add("If the project uses a virtual environment, activate it or invoke its interpreter directly; installing into a different interpreter will not fix this process.");
      }
      break;
    case "TypeError":
      if (/nonetype/.test(lower) || /none type/.test(lower)) {
        add("A value is `None` where the operation expects another type. Trace the producer of that value and decide whether to handle the absent case or correct the function contract.");
      } else if (/missing .*required positional argument|unexpected keyword argument/.test(lower)) {
        add("Compare the call site with the callable's current signature. Check positional versus keyword arguments and whether the function or dependency version changed.");
      } else if (/not .* iterable|not subscriptable|not callable/.test(lower)) {
        add("Inspect the runtime type immediately before the failing operation with `type(value)` and verify that the object supports the operation being used.");
      } else {
        add("Compare the runtime types of the operands with the operation's contract. Validate or convert input at the boundary instead of relying on implicit coercion.");
      }
      break;
    case "AttributeError":
      if (/nonetype/.test(lower)) {
        add("The receiver is `None`. Trace where it is assigned or returned, and handle the missing-value path before accessing the attribute.");
      } else {
        add("Inspect the receiver's actual type and available attributes. Check for a misspelled attribute, an API-version mismatch, or a value of a different type than expected.");
      }
      break;
    case "KeyError":
      add("Inspect the keys actually present in the mapping. Use an explicit membership check, `dict.get()`, or a deliberate default only when a missing key is valid in the domain.");
      break;
    case "IndexError":
      add("Check the collection length and the index at the failing line. Verify empty-input and boundary cases before indexing.");
      break;
    case "ValueError":
      add("The value has an acceptable general type but is invalid for this operation. Validate the input domain and inspect the exact value passed to the failing call.");
      break;
    case "ZeroDivisionError":
      add("Check the denominator before division. Decide whether zero is invalid input, a meaningful special case, or evidence that an earlier calculation is wrong.");
      break;
    case "FileNotFoundError":
      add("Resolve the path against the process working directory, not just the source file's directory. Check relative paths, spelling, case sensitivity, and whether the file is created before it is read.");
      add("For project assets, consider resolving paths from a known project root or package resource rather than depending on the caller's current directory.");
      break;
    case "PermissionError":
      add("Check the file or directory permissions and whether another process is holding a restrictive lock. Prefer correcting the target path or least-privilege permissions over running the whole program as an administrator.");
      break;
    case "RecursionError":
      add("Check that every recursive path makes progress toward a base case. Also inspect cycles in nested data and whether an iterative algorithm would be safer.");
      break;
    case "UnicodeDecodeError":
    case "UnicodeEncodeError":
      add("Make the text encoding explicit at the input/output boundary. Confirm the file's actual encoding instead of suppressing decoding errors or silently replacing bytes.");
      break;
    case "MemoryError":
      add("Measure peak memory and inspect the size of intermediate objects. Process large inputs incrementally, release unneeded references, and avoid materializing duplicate copies of the full dataset.");
      break;
    case "AssertionError":
      add("Compare the expected value with the actual value and identify which invariant the assertion was intended to protect. Fix the underlying state or revise an outdated expectation, not the assertion merely to make the test pass.");
      break;
    case "CancelledError":
      add("Trace who cancelled the task and whether cancellation is part of normal shutdown. Use structured task cleanup and re-raise cancellation after releasing resources.");
      break;
    default:
      if (/no running event loop/.test(lower)) {
        add("Use the event loop appropriate to the execution environment. In a synchronous entry point, `asyncio.run()` can own the loop; inside an already-running loop, await the coroutine instead.");
      } else if (/asyncio\.run\(\) cannot be called from a running event loop/.test(lower)) {
        add("This code is already running inside an event loop. Await the coroutine directly instead of nesting `asyncio.run()`.");
      } else if (/was never awaited|coroutine .* was never awaited/.test(lower)) {
        add("A coroutine object was created but not awaited or scheduled. Add `await` in an async function or use an explicit task API when concurrent execution is intended.");
      } else if (/no matching distribution|could not find a version|resolutionimpossible|conflicting dependencies/.test(lower)) {
        add("Check the package name, Python version constraints, platform compatibility, configured package index, and pinned transitive dependency versions before changing the requirement.");
      } else if (category === "async-concurrency") {
        add("Trace task creation, awaiting, cancellation, and resource ownership. Prefer structured concurrency and make cancellation cleanup explicit.");
      } else {
        add("Read the innermost failing frame first, inspect the values crossing that line, and reproduce the smallest input that triggers the same failure.");
      }
  }

  return suggestions.slice(0, 3);
}

export function createPythonDiagnosticEvent(
  params: PythonDiagnosticParams,
  context: AdapterContext,
): DiagnosticEvent {
  const category =
    params.category ??
    categoryForPythonException(params.exceptionType, params.message, params.tool);
  const timestamp = context.timestamp;
  const normalizedCode = params.code ?? params.exceptionType ?? "PYTHON_DIAGNOSTIC";
  const locationKey = params.location
    ? `${params.location.file ?? ""}:${params.location.line ?? ""}:${params.location.column ?? ""}`
    : "";
  const fingerprintInput = [
    params.tool,
    normalizedCode,
    locationKey,
    params.message.trim().replace(/\s+/g, " ").toLowerCase(),
  ].join("|");
  const fingerprint = `python:${createHash("sha256").update(fingerprintInput).digest("hex").slice(0, 20)}`;
  const confidence = Math.max(
    0.4,
    Math.min(0.99, (params.confidence ?? 0.9) - (context.truncated ? 0.12 : 0)),
  );
  const sourceKind =
    params.tool === "pytest" || params.tool === "unittest"
      ? "test"
      : ["ruff", "flake8", "pylint"].includes(params.tool)
        ? "linter"
        : ["mypy", "pyright"].includes(params.tool)
          ? "compiler"
          : "runtime";

  const suggestions = suggestionsForPythonDiagnostic(
    params.exceptionType,
    params.message,
    category,
  );

  if (context.truncated) {
    suggestions.push({
      description: "The captured diagnostic output was truncated. Increase the CLI diagnostic capture limit or reproduce the failure with a shorter traceback before trusting frame ordering or chained-exception context.",
      confidence: 0.99,
      provenance: "context",
    });
  }

  return validateDiagnosticEvent({
    schemaVersion: "1.0",
    id: `${fingerprint}:${timestamp}`,
    fingerprint,
    timestamp,
    source: {
      adapter: "python-diagnostics",
      sourceKind,
      toolName: params.tool,
      language: "python",
      ecosystem: "python",
    },
    original: {
      message: params.message,
      code: normalizedCode,
    },
    severity: params.severity ?? "error",
    category,
    location: params.location,
    related: params.related ?? [],
    sourceSnippet: params.sourceSnippet?.slice(0, 1200),
    stackTrace: params.stackTrace?.slice(0, 12000),
    suggestions,
    classification: {
      confidence,
      provenance: params.confidence === undefined ? "rule" : "heuristic",
    },
    raw: {
      language: "python",
      tool: params.tool,
      pythonExceptionType: params.exceptionType,
      ruleId: params.ruleId,
      testId: params.testId,
      command: context.command,
      exitCode: context.exitCode,
      signal: context.signal,
      outputTruncated: context.truncated,
      ...params.raw,
    },
  });
}
