import type { DiagnosticEvent } from "@bugbanter/diagnostic-schema";

import type {
  AdapterContext,
  AdapterInput,
  DiagnosticAdapterContract,
} from "../api/index.js";
import {
  hasPythonToolDiagnosticSignature,
  inferPythonTool,
  parsePythonToolDiagnostics,
} from "./tooling.js";
import { parsePythonTracebackDiagnostics } from "./traceback.js";

export {
  createPythonDiagnosticEvent,
  categoryForPythonException,
  suggestionsForPythonDiagnostic,
  stripPythonTerminalEscapes,
} from "./common.js";
export type {
  PythonDiagnosticParams,
  PythonTool,
} from "./common.js";
export {
  inferPythonTool,
  hasPythonToolDiagnosticSignature,
  parsePythonToolDiagnostics,
} from "./tooling.js";
export {
  parsePythonTracebacks,
  parsePythonTracebackDiagnostics,
  type ParsedPythonTraceback,
} from "./traceback.js";

export const pythonDiagnosticAdapter: DiagnosticAdapterContract = {
  id: "python-diagnostics",
  sourceKind: "runtime",
  supportedTools: [
    "python",
    "python3",
    "py",
    "pytest",
    "unittest",
    "ruff",
    "flake8",
    "pylint",
    "mypy",
    "pyright",
    "pip",
    "pip3",
    "uv",
  ],

  detect(input: AdapterInput, _context: AdapterContext): boolean {
    if (!input.text.trim()) {
      return false;
    }

    const tool = inferPythonTool(input);
    // In a Python-language run, unknown stderr/stdout can still contain a
    // regular traceback that the runtime parser can handle. Matching on a
    // known tool lets the parser decide whether that output is actionable.
    return (
      hasPythonToolDiagnosticSignature(input.text) ||
      (tool === "unittest" && /^\s*(?:FAIL|ERROR):\s+/m.test(input.text)) ||
      (tool === "pytest" && /^\s*(?:FAILED|ERROR)\s+.+/m.test(input.text)) ||
      (tool === "pylint" && /"message-id"\s*:|"symbol"\s*:/m.test(input.text))
    );
  },

  parse(input: AdapterInput, context: AdapterContext): DiagnosticEvent[] {
    const tool = inferPythonTool(input);
    const runtime = parsePythonTracebackDiagnostics(input, context);
    const tooling = parsePythonToolDiagnostics(input, context, tool);
    const seen = new Set<string>();

    return [...runtime, ...tooling].filter((event) => {
      if (seen.has(event.fingerprint)) {
        return false;
      }
      seen.add(event.fingerprint);
      return true;
    });
  },
};
