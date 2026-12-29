import type {
  DiagnosticEvent,
  DiagnosticLocation,
  Severity,
} from "@bugbanter/diagnostic-schema";

import type { AdapterContext, AdapterInput } from "../api/index.js";
import {
  createPythonDiagnosticEvent,
  stripPythonTerminalEscapes,
  type PythonTool,
} from "./common.js";

const TOOL_NAMES: Readonly<Record<string, PythonTool>> = {
  python: "python",
  pythonw: "python",
  py: "python",
  pytest: "pytest",
  unittest: "unittest",
  ruff: "ruff",
  flake8: "flake8",
  pylint: "pylint",
  mypy: "mypy",
  pyright: "pyright",
  pip: "pip",
  pip3: "pip",
  uv: "uv",
};

function basename(value: string): string {
  return value.split(/[\\/]/).at(-1)?.toLowerCase().replace(/\.exe$/, "") ?? value.toLowerCase();
}

export function inferPythonTool(input: AdapterInput): PythonTool | undefined {
  const normalizedText = stripPythonTerminalEscapes(input.text);

  // Diagnostic output can identify a wrapped tool even when its parent command
  // is a generic runtime such as node, uv, or a task runner.
  if (/^\s*(?:FAILED|ERROR)\s+.+?::/m.test(normalizedText) ||
      /^\s*ERROR\s+collecting\s+/m.test(normalizedText)) {
    return "pytest";
  }
  if (/(?:Could not find a version that satisfies the requirement|No matching distribution found for|ResolutionImpossible)/i.test(normalizedText)) {
    const commandTokens = [
      input.toolName ?? "",
      input.command ?? "",
      ...(input.args ?? []),
    ].map((candidate) => basename(candidate.trim().split(/\s+/)[0] ?? ""));
    return commandTokens.includes("uv") ? "uv" : "pip";
  }
  if (/^\s*(?:FAIL|ERROR):\s+/m.test(normalizedText)) {
    return "unittest";
  }
  if (/"generalDiagnostics"\s*:/m.test(normalizedText) ||
      /^.+?\.py:\d+:\d+\s+-\s+(?:error|warning|information):/m.test(normalizedText)) {
    return "pyright";
  }
  if (/"message-id"\s*:|"symbol"\s*:/m.test(normalizedText)) {
    return "pylint";
  }
  if (/^(?:[A-Z][A-Z0-9]*?\d{2,4})(?:\s+\[[^\]]+\])?\s+.+\n\s*-->\s+.+?:\d+:\d+/m.test(normalizedText) ||
      /^.+?\.pyi?:\d+:\d+:\s+[A-Z][A-Z0-9]*?\d{2,4}\s+/m.test(normalizedText) ||
      /"filename"\s*:/m.test(normalizedText)) {
    return "ruff";
  }
  if (/^.+?\.pyi?:\d+:\s*(?:error|warning|note):.*\[[\w-]+\]/m.test(normalizedText)) {
    return "mypy";
  }
  const args = (input.args ?? []).map((arg) => basename(arg));
  const specificTools = [
    "pytest", "unittest", "ruff", "flake8", "pylint", "mypy", "pyright",
    "pip", "pip3",
  ];
  const specific = [...(input.toolName ? [basename(input.toolName)] : []), ...args]
    .find((candidate) => specificTools.includes(candidate));
  if (specific && TOOL_NAMES[specific]) {
    return TOOL_NAMES[specific];
  }

  const moduleIndex = args.indexOf("-m");
  if (moduleIndex >= 0) {
    const moduleTool = args[moduleIndex + 1];
    if (moduleTool && TOOL_NAMES[moduleTool]) {
      return TOOL_NAMES[moduleTool];
    }
  }

  const candidates = [
    input.toolName ?? "",
    input.command ?? "",
    ...args,
  ];

  for (const candidate of candidates) {
    const token = basename(candidate.trim().split(/\s+/)[0] ?? "");
    const direct = TOOL_NAMES[token];
    if (direct) {
      return direct;
    }
    if (/^python\d+(?:\.\d+)*$/.test(token)) {
      return "python";
    }
  }

  return undefined;
}

interface ToolDiagnosticMatch {
  readonly tool: PythonTool;
  readonly code: string;
  readonly message: string;
  readonly severity: Severity;
  readonly category: DiagnosticEvent["category"];
  readonly location?: DiagnosticLocation;
  readonly ruleId?: string;
  readonly testId?: string;
  readonly confidence: number;
  readonly raw?: Record<string, unknown>;
}

function categoryForRule(ruleId: string, message: string): DiagnosticEvent["category"] {
  if (/^(?:F821|E0602|undefined-variable|reportUndefinedVariable)$/.test(ruleId) || /undefined variable|name .+ is not defined/i.test(message)) {
    return "undefined-symbol";
  }
  if (/cannot find module|missing import|import .* could not be resolved/i.test(message)) {
    return "missing-dependency";
  }
  if (/name .+ is not defined|undefined name|cannot be resolved/i.test(message)) {
    return "undefined-symbol";
  }
  if (/incompatible type|incompatible return value|argument .* has incompatible type|does not satisfy/i.test(message)) {
    return "type-mismatch";
  }
  if (/^(?:assignment|arg-type|return-value|reportArgumentType|reportAssignmentType)$/.test(ruleId)) {
    return "type-mismatch";
  }
  if (/^(?:E999|syntax-error)$/.test(ruleId)) {
    return "syntax";
  }
  return "logic";
}

function suggestionsForRule(ruleId: string, message: string): string[] {
  switch (ruleId.toUpperCase()) {
    case "F401":
      return ["Remove the unused import, or use it if the import was intended to register or expose a side effect."];
    case "F821":
      return ["Check the identifier spelling and scope. If it is supplied dynamically, declare the dependency explicitly so static analysis can see it."];
    case "F841":
      return ["Remove the unused local assignment or use the value. If the assignment is intentional for debugging, keep it out of production code."];
    case "E501":
      return ["Split the expression or extract a well-named intermediate value while preserving readability; avoid changing the configured line length solely to hide a dense statement."];
    case "E722":
      return ["Catch the specific exception types the code can recover from. A bare except also catches process-control exceptions and obscures the failure contract."];
    case "B006":
      return ["Avoid mutable objects as default arguments. Use None as the default and create the mutable value inside the function."];
    default:
      return [
        `Inspect rule ${ruleId} and its documented rationale, then fix the underlying code rather than suppressing the diagnostic without a reason.`,
        message,
      ];
  }
}

function severityForRule(ruleId: string, message: string): Severity {
  if (/^(?:E|F|error)/i.test(ruleId) || /syntax error/i.test(message)) {
    return "error";
  }
  if (/^(?:W|warning)/i.test(ruleId)) {
    return "warning";
  }
  // Linter codes such as B/N/I are actionable findings even when they are
  // not classified as compiler errors. Do not demote them to informational.
  return "warning";
}

function parseRuffFlake8PylintLine(
  line: string,
  expectedTool: PythonTool,
): ToolDiagnosticMatch | undefined {
  const pylint = line.match(/^(.+?\.py):(\d+):(\d+):\s*([A-Z]\d{4}):\s*(.+?)(?:\s+\(([^)]+)\))?$/);
  if (pylint) {
    const ruleId = pylint[4] ?? "PYLINT";
    return {
      tool: "pylint",
      code: ruleId,
      ruleId,
      message: pylint[5] ?? line,
      severity: ruleId.startsWith("E") || ruleId.startsWith("F")
      ? "error"
      : ruleId.startsWith("W")
        ? "warning"
        : "info",
      category: categoryForRule(ruleId, pylint[5] ?? ""),
      location: {
        file: pylint[1],
        line: Number(pylint[2]),
        column: Number(pylint[3]) + 1,
      },
      confidence: 0.96,
      raw: { pylintSymbol: pylint[6] },
    };
  }

  const concise = line.match(/^(.+?\.py):(\d+):(\d+):\s*([A-Z][A-Z0-9]{0,7}\d{1,4})\s+(?:\[[^\]]+\]\s*)?(.+?)$/);
  if (!concise) {
    return undefined;
  }

  const ruleId = concise[4] ?? "PYTHON_LINT";
  const message = concise[5] ?? line;
  return {
    tool: expectedTool,
    code: ruleId,
    ruleId,
    message,
    severity: severityForRule(ruleId, message),
    category: categoryForRule(ruleId, message),
    location: {
      file: concise[1],
      line: Number(concise[2]),
      column: Number(concise[3]),
    },
    confidence: 0.95,
    raw: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberField(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : undefined;
}

function stringField(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function parseRuffFullDiagnostics(
  lines: readonly string[],
): ToolDiagnosticMatch[] {
  const matches: ToolDiagnosticMatch[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const header = (lines[index] ?? "").match(/^\s*([A-Z]{1,4}\d{2,4})(?:\s+\[[^\]]+\])?\s+(.+)$/);
    if (!header) {
      continue;
    }

    let location: DiagnosticLocation | undefined;
    for (let offset = 1; offset <= 6 && index + offset < lines.length; offset += 1) {
      const position = (lines[index + offset] ?? "").match(/-->\s+(.+):(\d+):(\d+)/);
      if (position) {
        location = {
          file: position[1],
          line: Number(position[2]),
          column: Number(position[3]),
        };
        break;
      }
      if (/^[A-Z]{1,4}\d{2,4}\s+/.test((lines[index + offset] ?? "").trim())) {
        break;
      }
    }

    if (location) {
      const ruleId = header[1] ?? "RUFF";
      const message = header[2] ?? lines[index] ?? "";
      matches.push({
        tool: "ruff",
        code: ruleId,
        ruleId,
        message,
        severity: severityForRule(ruleId, message),
        category: categoryForRule(ruleId, message),
        location,
        confidence: 0.97,
      });
    }
  }
  return matches;
}

function parseJsonToolDiagnostics(
  text: string,
  tool: PythonTool,
): ToolDiagnosticMatch[] {
  let decoded: unknown;
  try {
    decoded = JSON.parse(text);
  } catch {
    return [];
  }

  if (tool === "ruff" && Array.isArray(decoded)) {
    const matches: ToolDiagnosticMatch[] = [];
    for (const item of decoded) {
      if (!isRecord(item) || !isRecord(item.location)) {
        continue;
      }
      const code = stringField(item["code"]);
      const message = stringField(item["message"]);
      const file = stringField(item["filename"]);
      const row = numberField(item.location["row"]);
      const column = numberField(item.location["column"]);
      if (!code || !message || !file || row === undefined || column === undefined) {
        continue;
      }
      matches.push({
        tool: "ruff",
        code,
        ruleId: code,
        message,
        severity: severityForRule(code, message),
        category: categoryForRule(code, message),
        location: { file, line: row, column },
        confidence: 0.99,
        raw: { fix: item["fix"] },
      });
    }
    return matches;
  }

  if (tool === "pylint" && Array.isArray(decoded)) {
    const matches: ToolDiagnosticMatch[] = [];
    for (const item of decoded) {
      if (!isRecord(item)) {
        continue;
      }
      const file = stringField(item["path"]);
      const message = stringField(item["message"]);
      const code = stringField(item["message-id"]) ?? stringField(item["symbol"]) ?? "PYLINT";
      const line = numberField(item["line"]);
      const column = numberField(item["column"]);
      if (!file || !message || line === undefined) {
        continue;
      }
      const type = stringField(item["type"]) ?? "convention";
      matches.push({
        tool: "pylint",
        code,
        ruleId: code,
        message,
        severity: type === "error" || type === "fatal" ? "error" : type === "warning" ? "warning" : "info",
        category: categoryForRule(code, message),
        location: {
          file,
          line,
          column: column === undefined ? undefined : column + 1,
        },
        confidence: 0.99,
        raw: {
          symbol: item["symbol"],
          module: item["module"],
          object: item["obj"],
        },
      });
    }
    return matches;
  }

  if (tool === "pyright" && isRecord(decoded) && Array.isArray(decoded["generalDiagnostics"])) {
    const matches: ToolDiagnosticMatch[] = [];
    for (const item of decoded["generalDiagnostics"]) {
      if (!isRecord(item) || !isRecord(item["range"])) {
        continue;
      }
      const file = stringField(item["file"]);
      const message = stringField(item["message"]);
      const ruleId = stringField(item["rule"]) ?? "pyright";
      const start = item["range"]["start"];
      if (!file || !message || !isRecord(start)) {
        continue;
      }
      const line = numberField(start["line"]);
      const column = numberField(start["character"]);
      if (line === undefined || column === undefined) {
        continue;
      }
      const level = stringField(item["severity"]) ?? "error";
      matches.push({
        tool: "pyright",
        code: ruleId,
        ruleId,
        message,
        severity: level === "information" ? "info" : level === "warning" ? "warning" : "error",
        category: categoryForRule(ruleId, message),
        location: {
          file,
          line: line + 1,
          column: column + 1,
        },
        confidence: 0.99,
        raw: { pyrightRange: item["range"] },
      });
    }
    return matches;
  }

  return [];
}

function parseMypyLine(line: string): ToolDiagnosticMatch | undefined {
  const match = line.match(/^(.+?\.py):(?:(\d+):)?(?:(\d+):)?\s*(error|warning|note):\s*(.+?)(?:\s+\[([\w-]+)\])?$/);
  if (!match) {
    return undefined;
  }

  const ruleId = match[6] ?? "mypy";
  const message = match[5] ?? line;
  const severity = (match[4] ?? "error") === "note"
    ? "info"
    : (match[4] ?? "error") === "warning"
      ? "warning"
      : "error";

  return {
    tool: "mypy",
    code: ruleId,
    ruleId,
    message,
    severity,
    category: categoryForRule(ruleId, message),
    location: {
      file: match[1],
      line: match[2] ? Number(match[2]) : undefined,
      column: match[3] ? Number(match[3]) : undefined,
    },
    confidence: 0.97,
  };
}

function parsePyrightLine(line: string): ToolDiagnosticMatch | undefined {
  const match = line.match(/^\s*(.+?\.py):(\d+):(\d+)\s+-\s+(error|warning|information):\s*(.+?)(?:\s+\((report[\w]+)\))?$/i);
  if (!match) {
    return undefined;
  }

  const ruleId = match[6] ?? "pyright";
  const message = match[5] ?? line;
  const level = (match[4] ?? "error").toLowerCase();
  const severity = level === "information" ? "info" : level === "warning" ? "warning" : "error";

  return {
    tool: "pyright",
    code: ruleId,
    ruleId,
    message,
    severity,
    category: categoryForRule(ruleId, message),
    location: {
      file: match[1],
      line: Number(match[2]),
      column: Number(match[3]),
    },
    confidence: 0.97,
  };
}

function parsePytestLine(line: string): ToolDiagnosticMatch | undefined {
  const collection = line.match(/^\s*ERROR\s+collecting\s+(.+?)\s*$/);
  if (collection) {
    return {
      tool: "pytest",
      code: "PYTEST_COLLECTION_ERROR",
      message: `Pytest could not collect ${collection[1]}`,
      severity: "error",
      category: "test-failure",
      location: { file: collection[1] ?? "" },
      testId: collection[1],
      confidence: 0.94,
    };
  }

  const summary = line.match(/^\s*(FAILED|ERROR)\s+(.+?)(?:\s+-\s+(.+))?\s*$/);
  if (summary) {
    const testId = summary[2] ?? "pytest";
    const message = summary[3] ?? `${summary[1]} ${testId}`;
    const file = testId.split("::")[0];
    return {
      tool: "pytest",
      code: summary[1] === "FAILED" ? "PYTEST_FAILED" : "PYTEST_ERROR",
      message,
      severity: "error",
      category: "test-failure",
      location: file ? { file } : undefined,
      testId,
      confidence: 0.94,
    };
  }

  return undefined;
}

function parseUnittestLine(line: string): ToolDiagnosticMatch | undefined {
  const match = line.match(/^\s*(FAIL|ERROR):\s*(.+?)(?:\s+\((.+)\))?\s*$/);
  if (!match) {
    return undefined;
  }

  return {
    tool: "unittest",
    code: match[1] === "FAIL" ? "UNITTEST_FAILURE" : "UNITTEST_ERROR",
    message: `${match[1]}: ${match[2]}`,
    severity: "error",
    category: "test-failure",
    testId: match[3] ? `${match[2]} (${match[3]})` : match[2],
    confidence: 0.93,
  };
}

function parsePythonWarningLine(line: string): ToolDiagnosticMatch | undefined {
  const match = line.match(/^(.+?\.py):(\d+):\s*(DeprecationWarning|PendingDeprecationWarning|SyntaxWarning|RuntimeWarning|ResourceWarning|UserWarning|FutureWarning|ImportWarning|BytesWarning|EncodingWarning):\s*(.+)$/);
  if (!match) {
    return undefined;
  }
  const warningType = match[3] ?? "PythonWarning";
  return {
    tool: "python",
    code: warningType,
    message: match[4] ?? line,
    severity: "warning",
    category: warningType === "ImportWarning" ? "missing-dependency" : "logic",
    location: {
      file: match[1],
      line: Number(match[2]),
    },
    confidence: 0.97,
  };
}

function parsePackageManagerLine(line: string, tool: "pip" | "uv"): ToolDiagnosticMatch | undefined {
  const noVersion = line.match(/(?:Could not find a version that satisfies the requirement|No matching distribution found for)\s+(.+?)(?:\s*\(|$)/i);
  if (noVersion) {
    const requirement = noVersion[1] ?? "the requested package";
    return {
      tool,
      code: "PYTHON_PACKAGE_NOT_RESOLVABLE",
      message: `No compatible distribution was found for ${requirement}`,
      severity: "error",
      category: "missing-dependency",
      confidence: 0.96,
      raw: { requirement },
    };
  }

  if (/ResolutionImpossible|conflicting dependencies|dependency resolution failed/i.test(line)) {
    return {
      tool,
      code: "PYTHON_DEPENDENCY_CONFLICT",
      message: line.trim(),
      severity: "error",
      category: "missing-dependency",
      confidence: 0.9,
    };
  }

  return undefined;
}

function toDiagnostic(match: ToolDiagnosticMatch, context: AdapterContext): DiagnosticEvent {
  const additionalSuggestions = match.ruleId
    ? suggestionsForRule(match.ruleId, match.message)
    : [];
  const event = createPythonDiagnosticEvent(
    {
      tool: match.tool,
      code: match.code,
      message: match.message,
      severity: match.severity,
      category: match.category,
      location: match.location,
      ruleId: match.ruleId,
      testId: match.testId,
      confidence: match.confidence,
      raw: match.raw,
    },
    context,
  );

  if (additionalSuggestions.length === 0) {
    return event;
  }

  return {
    ...event,
    suggestions: [
      ...additionalSuggestions.map((description) => ({
        description,
        confidence: 0.86,
        provenance: "rule" as const,
      })),
      ...event.suggestions,
    ].slice(0, 4),
  };
}

export function parsePythonToolDiagnostics(
  input: AdapterInput,
  context: AdapterContext,
  toolOverride?: PythonTool,
): DiagnosticEvent[] {
  const tool = toolOverride ?? inferPythonTool(input);
  if (!tool) {
    return [];
  }

  const normalizedText = stripPythonTerminalEscapes(input.text);
  const lines = normalizedText.split(/\r?\n/);
  const fatalLine = lines.find((line) => /Fatal Python error:/.test(line));
  if (tool === "python" && fatalLine) {
    const fatal = fatalLine.match(/Fatal Python error:\s*(.+)/);
    const frames = lines
      .map((line) =>
        line.match(/File ["'](.+?)["'], line (\d+)/),
      )
      .filter((match): match is RegExpMatchArray => match !== null);
    const lastFrame = frames.at(-1);
    return [
      createPythonDiagnosticEvent(
        {
          tool: "python",
          code: "PYTHON_FATAL_ERROR",
          exceptionType: "FatalPythonError",
          message: fatal?.[1] ?? fatalLine.trim(),
          severity: "fatal",
          category: "runtime-exception",
          location: lastFrame
            ? { file: lastFrame[1] ?? "<unknown>", line: Number(lastFrame[2]) }
            : undefined,
          stackTrace: normalizedText,
          confidence: 0.98,
          raw: { fatal: true, faulthandler: true },
        },
        context,
      ),
    ];
  }

  if ((tool === "ruff" || tool === "pyright" || tool === "pylint") && /^[\s]*(?:\[|\{)/.test(normalizedText)) {
    const jsonMatches = parseJsonToolDiagnostics(normalizedText, tool);
    if (jsonMatches.length > 0) {
      return jsonMatches.map((match) => toDiagnostic(match, context));
    }
  }

  const matches: ToolDiagnosticMatch[] = [];

  if (tool === "ruff") {
    matches.push(...parseRuffFullDiagnostics(lines));
  }

  for (const line of lines) {
    let match: ToolDiagnosticMatch | undefined;

    if (tool === "ruff" || tool === "flake8" || tool === "pylint") {
      match = parseRuffFlake8PylintLine(line, tool);
    } else if (tool === "mypy") {
      match = parseMypyLine(line);
    } else if (tool === "pyright") {
      match = parsePyrightLine(line);
    } else if (tool === "pytest") {
      match = parsePytestLine(line) ?? parsePythonWarningLine(line);
    } else if (tool === "unittest") {
      match = parseUnittestLine(line);
    } else if (tool === "pip" || tool === "uv") {
      match = parsePackageManagerLine(line, tool);
    } else if (tool === "python") {
      match = parsePythonWarningLine(line);
    }

    if (match) {
      matches.push(match);
    }
  }

  // Pytest's short summary is authoritative. Avoid emitting an additional
  // generic event for every "E   ..." assertion detail in the same report.
  if (tool === "pytest" && matches.some((match) => match.code.startsWith("PYTEST_"))) {
    return matches.map((match) => toDiagnostic(match, context));
  }

  return matches.map((match) => toDiagnostic(match, context));
}

export function hasPythonToolDiagnosticSignature(text: string): boolean {
  const normalized = stripPythonTerminalEscapes(text);
  return (
    /Fatal Python error:/.test(normalized) ||
    /^.+?\.py:\d+:\s*(?:DeprecationWarning|PendingDeprecationWarning|SyntaxWarning|RuntimeWarning|ResourceWarning|UserWarning|FutureWarning|ImportWarning|BytesWarning|EncodingWarning):/m.test(normalized) ||
    (
      /^\\s*(?:File ["'][^"']+["'], line \\d+|Cell In\\[[^\\]]+\\], line \\d+)/m.test(normalized) &&
      /^\\s*(?:SyntaxError|IndentationError|TabError):/m.test(normalized)
    ) ||
    /Traceback \(most recent call last\):/.test(normalized) ||
    /Exception Group Traceback/.test(normalized) ||
    /"generalDiagnostics"\s*:|"filename"\s*:|"message-id"\s*:|"symbol"\s*:/m.test(normalized) ||
    /^.+?\.py:\d+:\d+:\s+[A-Z][A-Z0-9]{1,8}\d{2,4}\s+/m.test(normalized) ||
    /^[A-Z][A-Z0-9]{1,8}\d{2,4}(?:\s+\[[^\]]+\])?\s+.+\n\s*-->\s+.+?\.py:\d+:\d+/m.test(normalized) ||
    /^.+?\.py:\d+:\s*(?:\d+:)?\s*(?:error|warning|note):/m.test(normalized) ||
    /^.+?\.py:\d+:\d+\s+-\s+(?:error|warning|information):/m.test(normalized) ||
    /^\s*(?:FAILED|ERROR)\s+.+?::/m.test(normalized) ||
    /^\s*ERROR\s+collecting\s+.+$/m.test(normalized) ||
    /(?:Could not find a version that satisfies the requirement|No matching distribution found for|ResolutionImpossible)/i.test(normalized)
  );
}
