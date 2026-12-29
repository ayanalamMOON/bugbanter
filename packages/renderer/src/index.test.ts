import { describe, expect, it } from "vitest";

import type { DiagnosticEvent } from "@bugbanter/diagnostic-schema";
import type { RenderedPersonalityResponse } from "@bugbanter/personality";

import {
  renderDiagnosticJson,
  renderDiagnosticTerminal,
  sanitizeTerminalText,
} from "./index.js";

const event: DiagnosticEvent = {
  schemaVersion: "1.0",
  id: "shell-1",
  fingerprint: "shell-cnf:bash:abc",
  timestamp: "2026-12-29T09:15:00.000Z",
  source: {
    adapter: "shell-command-not-found",
    sourceKind: "shell",
    toolName: "bash",
  },
  original: {
    message: "bash: gti: command not found",
  },
  severity: "error",
  category: "build-shell-config",
  related: [],
  suggestions: [
    {
      description: 'Verify that "gti" is spelled correctly and available on your PATH.',
      confidence: 0.9,
      provenance: "rule",
    },
  ],
  classification: {
    confidence: 0.95,
    provenance: "rule",
  },
};

const response: RenderedPersonalityResponse = {
  personality: "sarcastic",
  requestedRoastLevel: 2,
  effectiveRoastLevel: 2,
  downgraded: false,
  templateId: "sarcastic-shell-2",
  banter: "The shell looked for gti and found nothing.",
  explanation: 'Verify that "gti" is spelled correctly and available on your PATH.',
};

describe("renderers", () => {
  it("renders plain terminal output without ANSI codes when color is disabled", () => {
    const out = renderDiagnosticTerminal(event, response, { color: false });
    expect(out).toContain("[BugBanter] build-shell-config (error)");
    expect(out).toContain("The shell looked for gti");
    expect(out).toContain("Why:");
    expect(out).not.toContain("\u001B[");
  });

  it("omits banter in quiet mode", () => {
    const out = renderDiagnosticTerminal(event, response, { quiet: true });
    expect(out).not.toContain("The shell looked for gti");
    expect(out).toContain("Why:");
  });

  it("strips control characters safely", () => {
    expect(sanitizeTerminalText("hello\u0007world")).toBe("helloworld");
  });

  it("renders valid machine-readable JSON", () => {
    const parsed = JSON.parse(renderDiagnosticJson(event, response)) as {
      schemaVersion: string;
      diagnostic: DiagnosticEvent;
      response: RenderedPersonalityResponse;
    };
    expect(parsed.schemaVersion).toBe("1.0");
    expect(parsed.diagnostic.id).toBe("shell-1");
    expect(parsed.response.templateId).toBe("sarcastic-shell-2");
  });
});
