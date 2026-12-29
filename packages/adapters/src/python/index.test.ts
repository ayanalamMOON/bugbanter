import { describe, expect, it } from "vitest";

import type { AdapterContext, AdapterInput } from "../api/index.js";
import {
  pythonDiagnosticAdapter,
  parsePythonTracebacks,
} from "./index.js";

const context: AdapterContext = {
  cwd: "/workspace/demo",
  timestamp: "2026-12-29T12:00:00.000Z",
  command: "python",
  args: ["app.py"],
  exitCode: 1,
  signal: null,
  stream: "stderr",
  truncated: false,
};

function input(text: string, overrides: Partial<AdapterInput> = {}): AdapterInput {
  return {
    text,
    command: "python",
    args: ["app.py"],
    cwd: context.cwd,
    stream: "stderr",
    ...overrides,
  };
}

describe("pythonDiagnosticAdapter", () => {
  it("parses a normal CPython traceback and points at the innermost frame", async () => {
    const text = [
      "Traceback (most recent call last):",
      '  File "/workspace/demo/app.py", line 18, in main',
      "    total = calculate(items)",
      '  File "/workspace/demo/math_utils.py", line 7, in calculate',
      "    return sum(items) / len(items)",
      "ZeroDivisionError: division by zero",
    ].join("\n");

    expect(await pythonDiagnosticAdapter.detect(input(text), context)).toBe(true);
    const events = await pythonDiagnosticAdapter.parse(input(text), context);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      source: { adapter: "python-diagnostics", language: "python", toolName: "python" },
      category: "runtime-exception",
      original: { code: "ZeroDivisionError", message: "division by zero" },
      location: {
        file: "/workspace/demo/math_utils.py",
        line: 7,
        snippet: "return sum(items) / len(items)",
      },
    });
    expect(events[0]?.suggestions[0]?.description).toContain("denominator");
  });

  it("extracts SyntaxError caret spans from modern interpreter tracebacks", () => {
    const text = [
      "Traceback (most recent call last):",
      '  File "broken.py", line 1',
      "    if ready print('go')",
      "              ^^^^^",
      "SyntaxError: invalid syntax",
    ].join("\n");

    const parsed = parsePythonTracebacks(text);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.exceptionType).toBe("SyntaxError");
    expect(parsed[0]?.location).toMatchObject({
      file: "broken.py",
      line: 1,
      column: 15,
      endColumn: 20,
    });
  });

  it("handles chained exceptions as separate causal traceback sections", () => {
    const text = [
      "Traceback (most recent call last):",
      '  File "loader.py", line 4, in load',
      "    raise ValueError('bad record')",
      "ValueError: bad record",
      "",
      "The above exception was the direct cause of the following exception:",
      "",
      "Traceback (most recent call last):",
      '  File "app.py", line 10, in main',
      "    load()",
      "RecordLoadError: could not load record",
    ].join("\n");

    const parsed = parsePythonTracebacks(text);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.exceptionType).toBe("ValueError");
    expect(parsed[1]?.exceptionType).toBe("RecordLoadError");
    expect(parsed[1]?.related[0]?.message).toContain("Caused by ValueError: bad record");
  });

  it("extracts multiple leaf errors from a Python exception group", () => {
    const text = [
      "+ Exception Group Traceback (most recent call last):",
      '|   File "tasks.py", line 20, in run_all',
      "|     raise ExceptionGroup('workers failed', errors)",
      "| ExceptionGroup: workers failed (2 sub-exceptions)",
      "+-+---------------- 1 ----------------",
      "| ValueError: invalid payload",
      "+---------------- 2 ----------------",
      "| TimeoutError: worker timed out",
      "+------------------------------------",
    ].join("\n");

    const parsed = parsePythonTracebacks(text);
    expect(parsed.map((item) => item.exceptionType)).toEqual([
      "ValueError",
      "TimeoutError",
    ]);
    expect(parsed[0]?.groupException).toBe(true);
  });

  it("classifies AttributeError as a runtime type-contract failure", async () => {
    const text = [
      "Traceback (most recent call last):",
      '  File "app.py", line 8, in render',
      "    user.profile.name",
      "AttributeError: 'NoneType' object has no attribute 'name'",
    ].join("\n");

    const events = await pythonDiagnosticAdapter.parse(input(text), context);
    expect(events).toHaveLength(1);
    expect(events[0]?.category).toBe("type-mismatch");
  });

  it("does not classify unrelated text as a Python diagnostic", async () => {
    expect(
      await pythonDiagnosticAdapter.detect(
        input("The deployment completed successfully."),
        context,
      ),
    ).toBe(false);
    expect(
      await pythonDiagnosticAdapter.parse(
        input("The deployment completed successfully."),
        context,
      ),
    ).toEqual([]);
  });

  it("reports truncated traceback evidence without pretending it is complete", async () => {
    const text = [
      "Traceback (most recent call last):",
      '  File "app.py", line 4, in run',
      "    broken()",
      "TypeError: invalid operation",
    ].join("\n");
    const result = await pythonDiagnosticAdapter.parse(
      input(text, { truncated: true }),
      { ...context, truncated: true },
    );

    expect(result[0]?.raw?.["outputTruncated"]).toBe(true);
    expect(result[0]?.suggestions.some((entry) => entry.description.includes("truncated"))).toBe(true);
  });

  it("parses multiple Python tracebacks in one captured stream", async () => {
    const text = [
      "Traceback (most recent call last):",
      '  File "a.py", line 1, in <module>',
      "    a()",
      "NameError: name 'a' is not defined",
      "",
      "Traceback (most recent call last):",
      '  File "b.py", line 2, in <module>',
      "    b()",
      "KeyError: 'missing'",
    ].join("\n");

    const events = await pythonDiagnosticAdapter.parse(input(text), context);
    expect(events).toHaveLength(2);
    expect(events.map((event) => event.category)).toEqual([
      "undefined-symbol",
      "runtime-exception",
    ]);
  });
});
