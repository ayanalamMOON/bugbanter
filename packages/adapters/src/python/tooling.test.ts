import { describe, expect, it } from "vitest";

import type { AdapterContext, AdapterInput } from "../api/index.js";
import {
  hasPythonToolDiagnosticSignature,
  inferPythonTool,
  parsePythonToolDiagnostics,
} from "./tooling.js";

const context: AdapterContext = {
  cwd: "/workspace/demo",
  timestamp: "2026-12-29T12:00:00.000Z",
  command: "ruff",
  args: ["check", "."],
  exitCode: 1,
  signal: null,
  stream: "stderr",
  truncated: false,
};

function input(
  text: string,
  command: string,
  args: readonly string[] = [],
): AdapterInput {
  return {
    text,
    command,
    args,
    cwd: context.cwd,
    stream: "stderr",
  };
}

describe("Python tooling diagnostics", () => {
  it("recognizes Ruff and Flake8 concise diagnostics", () => {
    const text = [
      "src/app.py:4:1: F401 [*] `json` imported but unused",
      "src/app.py:9:89: E501 line too long (102 > 88 characters)",
    ].join("\n");
    const events = parsePythonToolDiagnostics(input(text, "ruff"), context);

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      source: { toolName: "ruff", language: "python" },
      original: { code: "F401" },
      location: { file: "src/app.py", line: 4, column: 1 },
    });
    expect(events[0]?.suggestions[0]?.description).toContain("unused import");
    expect(events[1]?.original.code).toBe("E501");
  });

  it("recognizes Pylint diagnostics and severity", () => {
    const text = "src/app.py:1:0: C0114: Missing module docstring (missing-module-docstring)";
    const events = parsePythonToolDiagnostics(input(text, "pylint"), context);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      source: { toolName: "pylint" },
      original: { code: "C0114" },
      severity: "info",
      location: { file: "src/app.py", line: 1, column: 1 },
    });
  });

  it("parses mypy type errors and undefined symbols", () => {
    const text = [
      "src/service.py:12: error: Incompatible types in assignment (expression has type \"str\", variable has type \"int\")  [assignment]",
      "src/service.py:19: error: Name \"missing\" is not defined  [name-defined]",
    ].join("\n");
    const events = parsePythonToolDiagnostics(input(text, "mypy"), context);

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      source: { toolName: "mypy" },
      category: "type-mismatch",
      location: { file: "src/service.py", line: 12 },
      original: { code: "assignment" },
    });
    expect(events[1]?.category).toBe("undefined-symbol");
  });

  it("parses Pyright diagnostics with rule IDs and columns", () => {
    const text = "src/service.py:8:13 - error: Argument of type \"str\" cannot be assigned to parameter of type \"int\" (reportArgumentType)";
    const events = parsePythonToolDiagnostics(input(text, "pyright"), context);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      source: { toolName: "pyright" },
      category: "type-mismatch",
      original: { code: "reportArgumentType" },
      location: { file: "src/service.py", line: 8, column: 13 },
    });
  });

  it("parses pytest test failures and collection errors", () => {
    const text = [
      "FAILED tests/test_api.py::test_create_user - AssertionError: expected 201, got 500",
      "ERROR collecting tests/test_db.py",
    ].join("\n");
    const events = parsePythonToolDiagnostics(
      input(text, "python", ["-m", "pytest", "-q"]),
      context,
    );

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      source: { toolName: "pytest" },
      category: "test-failure",
      original: { code: "PYTEST_FAILED" },
      raw: { testId: "tests/test_api.py::test_create_user" },
    });
    expect(events[1]?.original.code).toBe("PYTEST_COLLECTION_ERROR");
  });

  it("parses unittest failure summaries", () => {
    const text = "FAIL: test_serialization (tests.test_models.ModelTests)";
    const events = parsePythonToolDiagnostics(
      input(text, "python", ["-m", "unittest"]),
      context,
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      source: { toolName: "unittest" },
      category: "test-failure",
      raw: { testId: "test_serialization (tests.test_models.ModelTests)" },
    });
  });

  it("recognizes pip and uv dependency resolution failures", () => {
    const missingVersion = parsePythonToolDiagnostics(
      input(
        "ERROR: Could not find a version that satisfies the requirement imaginary-lib>=99",
        "pip",
      ),
      context,
    );
    const missingDistribution = parsePythonToolDiagnostics(
      input(
        "ERROR: No matching distribution found for another-lib>=2",
        "pip",
      ),
      context,
    );
    const resolverConflict = parsePythonToolDiagnostics(
      input("ResolutionImpossible: conflicting dependencies", "uv"),
      context,
    );

    for (const events of [missingVersion, missingDistribution, resolverConflict]) {
      expect(events).toHaveLength(1);
      expect(events[0]?.category).toBe("missing-dependency");
    }
    expect(missingVersion[0]?.original.code).toBe("PYTHON_PACKAGE_NOT_RESOLVABLE");
    expect(missingDistribution[0]?.original.code).toBe("PYTHON_PACKAGE_NOT_RESOLVABLE");
    expect(resolverConflict[0]?.original.code).toBe("PYTHON_DEPENDENCY_CONFLICT");
  });

  it("parses Ruff's default multi-line full output format", () => {
    const text = [
      "F401 [*] `json` imported but unused",
      " --> src/app.py:1:8",
      "  |",
      "1 | import json",
      "  |        ^^^^",
      "  |",
      "help: Remove unused import: `json`",
    ].join("\n");
    const events = parsePythonToolDiagnostics(input(text, "ruff"), context);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      source: { toolName: "ruff" },
      original: { code: "F401" },
      location: { file: "src/app.py", line: 1, column: 8 },
    });
  });

  it("parses Ruff JSON output without evaluating or applying fixes", () => {
    const text = JSON.stringify([
      {
        code: "F401",
        message: "`json` imported but unused",
        filename: "src/app.py",
        location: { row: 1, column: 8 },
        end_location: { row: 1, column: 12 },
        fix: { applicability: "safe", message: "Remove unused import" },
      },
    ]);
    const events = parsePythonToolDiagnostics(input(text, "ruff"), context);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      original: { code: "F401" },
      location: { file: "src/app.py", line: 1, column: 8 },
      raw: {
        fix: { applicability: "safe", message: "Remove unused import" },
      },
    });
  });

  it("parses Pyright JSON output and converts zero-based ranges to one-based locations", () => {
    const text = JSON.stringify({
      generalDiagnostics: [
        {
          file: "/workspace/src/service.py",
          severity: "error",
          message: 'Argument of type "str" cannot be assigned to parameter of type "int"',
          range: {
            start: { line: 7, character: 12 },
            end: { line: 7, character: 19 },
          },
          rule: "reportArgumentType",
        },
      ],
      summary: { errorCount: 1, warningCount: 0, informationCount: 0 },
    });
    const events = parsePythonToolDiagnostics(input(text, "pyright"), context);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      category: "type-mismatch",
      location: { file: "/workspace/src/service.py", line: 8, column: 13 },
      original: { code: "reportArgumentType" },
    });
  });

  it("parses Pylint JSON output with a zero-based column", () => {
    const text = JSON.stringify([
      {
        type: "error",
        module: "app",
        obj: "",
        line: 10,
        column: 4,
        endLine: 10,
        endColumn: 9,
        path: "src/app.py",
        symbol: "undefined-variable",
        message: "Undefined variable 'missing'",
        "message-id": "E0602",
      },
    ]);
    const events = parsePythonToolDiagnostics(input(text, "pylint"), context);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      category: "undefined-symbol",
      severity: "error",
      location: { file: "src/app.py", line: 10, column: 5 },
    });
  });

  it("parses Python deprecation warnings and fatal runtime reports", () => {
    const warning = parsePythonToolDiagnostics(
      input('app.py:12: DeprecationWarning: old_api() is deprecated', "python"),
      context,
    );
    expect(warning).toHaveLength(1);
    expect(warning[0]).toMatchObject({
      severity: "warning",
      original: { code: "DeprecationWarning" },
      location: { file: "app.py", line: 12 },
    });

    const fatal = parsePythonToolDiagnostics(
      input(
        [
          "Fatal Python error: Segmentation fault",
          "Current thread 0x00001234 (most recent call first):",
          '  File "native_bridge.py", line 44 in invoke',
        ].join("\n"),
        "python",
      ),
      context,
    );
    expect(fatal).toHaveLength(1);
    expect(fatal[0]).toMatchObject({
      severity: "fatal",
      original: { code: "PYTHON_FATAL_ERROR" },
      location: { file: "native_bridge.py", line: 44 },
    });
  });

  it("identifies python -m tools before the interpreter executable", () => {
    expect(inferPythonTool(input("", "python", ["-m", "pytest"]))).toBe("pytest");
    expect(inferPythonTool(input("", "python3.12", ["-m", "pip", "install", "x"]))).toBe("pip");
  });

  it("only reports recognized Python tool signatures", () => {
    expect(hasPythonToolDiagnosticSignature("src/app.py:1:1: F401 unused import")).toBe(true);
    expect(hasPythonToolDiagnosticSignature("Traceback (most recent call last):")).toBe(true);
    expect(hasPythonToolDiagnosticSignature('[{"message-id":"E0602","symbol":"undefined-variable"}]')).toBe(true);
    expect(hasPythonToolDiagnosticSignature("Build completed")).toBe(false);
  });
});
