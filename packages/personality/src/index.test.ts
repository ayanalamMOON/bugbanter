import { describe, expect, it } from "vitest";

import type { DiagnosticEvent } from "@bugbanter/diagnostic-schema";

import { PersonalityEngine } from "./index.js";

const shellEvent: DiagnosticEvent = {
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
    code: "SHELL_COMMAND_NOT_FOUND",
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
  raw: { missingCommand: "gti" },
};

describe("PersonalityEngine", () => {
  it("suppresses banter when roastLevel is 0", () => {
    const engine = new PersonalityEngine();
    const res = engine.respond(shellEvent, { personality: "sarcastic", roastLevel: 0 });
    expect(res.effectiveRoastLevel).toBe(0);
    expect(res.banter).toBeUndefined();
    expect(res.explanation).toContain("gti");
  });

  it("downgrades security and low-confidence diagnostics to roastLevel 0", () => {
    const engine = new PersonalityEngine();
    const securityRes = engine.respond(
      { ...shellEvent, category: "security" },
      { personality: "angry", roastLevel: 3 },
    );
    const lowConfidenceRes = engine.respond(
      {
        ...shellEvent,
        classification: { confidence: 0.4, provenance: "heuristic" },
      },
      { personality: "sarcastic", roastLevel: 2 },
    );

    expect(securityRes.effectiveRoastLevel).toBe(0);
    expect(securityRes.downgraded).toBe(true);
    expect(lowConfidenceRes.effectiveRoastLevel).toBe(0);
    expect(lowConfidenceRes.downgraded).toBe(true);
  });

  it("sanitizes control characters and supports deterministic selection", () => {
    const engine = new PersonalityEngine();
    const tainted: DiagnosticEvent = {
      ...shellEvent,
      raw: { missingCommand: "bad\u0007cmd" },
    };
    const first = engine.respond(tainted, {
      personality: "sarcastic",
      roastLevel: 2,
      deterministic: true,
    });
    const second = engine.respond(tainted, {
      personality: "sarcastic",
      roastLevel: 2,
      deterministic: true,
    });

    expect(first.banter).toBeDefined();
    expect(first.banter).not.toContain("\u0007");
    expect(first.templateId).toBe(second.templateId);
  });

  it("selects language defaults and returns an explicit developer archetype lens", () => {
    const engine = new PersonalityEngine();
    const pythonResponse = engine.respond(
      { ...shellEvent, category: "runtime-exception" },
      { language: "python", deterministic: true },
    );
    const javaScriptResponse = engine.respond(
      { ...shellEvent, category: "runtime-exception" },
      { language: "javascript", deterministic: true },
    );

    expect(pythonResponse.personality).toBe("mentor");
    expect(pythonResponse.developerArchetype).toBe("pythonic-pragmatist");
    expect(pythonResponse.archetypeName).toBe("The Pythonic Pragmatist");
    expect(pythonResponse.banter).toBeDefined();
    expect(javaScriptResponse.personality).toBe("professor");
    expect(javaScriptResponse.developerArchetype).toBe("async-detective");
  });

});
