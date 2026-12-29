import { describe, expect, it } from "vitest";

import {
  AdapterRegistry,
  DiagnosticEngine,
  type DiagnosticAdapter,
} from "./index.js";

const validDiagnostic = {
  schemaVersion: "1.0" as const,
  id: "diag-1",
  fingerprint: "fp-1",
  timestamp: "2026-12-29T09:15:00.000Z",
  source: {
    adapter: "test-adapter",
    sourceKind: "shell" as const,
    toolName: "bash",
  },
  original: {
    message: "bash: nope: command not found",
  },
  severity: "error" as const,
  category: "build-shell-config" as const,
  related: [],
  suggestions: [],
  classification: {
    confidence: 0.9,
    provenance: "rule" as const,
  },
};

describe("DiagnosticEngine and AdapterRegistry", () => {
  it("registers adapters and rejects duplicate ids", () => {
    const registry = new AdapterRegistry();
    const adapter: DiagnosticAdapter = {
      id: "dup",
      sourceKind: "shell",
      supportedTools: ["bash"],
      detect: () => false,
      parse: () => [],
    };
    registry.register(adapter);
    expect(() => registry.register(adapter)).toThrow(/already registered/);
  });

  it("isolates throwing adapters and deduplicates fingerprints", async () => {
    const broken: DiagnosticAdapter = {
      id: "broken",
      sourceKind: "shell",
      supportedTools: ["bash"],
      detect: () => true,
      parse: () => {
        throw new Error("boom");
      },
    };
    const duplicateProducer: DiagnosticAdapter = {
      id: "valid",
      sourceKind: "shell",
      supportedTools: ["bash"],
      detect: () => true,
      parse: () => [validDiagnostic, validDiagnostic],
    };

    const events: string[] = [];
    const engine = new DiagnosticEngine([broken, duplicateProducer]);
    engine.subscribe((event) => {
      events.push(event.type);
    });

    const result = await engine.analyze({ text: "bash: nope: command not found" });
    expect(result.matchedAdapters).toEqual(["broken", "valid"]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.stage).toBe("parse");
    expect(result.diagnostics).toHaveLength(1);
    expect(events).toContain("diagnostic");
    expect(events).toContain("error");
    expect(events).toContain("complete");
  });

  it("records validation errors when an adapter emits an invalid diagnostic", async () => {
    const invalidAdapter: DiagnosticAdapter = {
      id: "invalid",
      sourceKind: "unknown",
      supportedTools: [],
      detect: () => true,
      parse: () => [
        {
          ...validDiagnostic,
          classification: { confidence: 2, provenance: "heuristic" },
        },
      ],
    };

    const engine = new DiagnosticEngine([invalidAdapter]);
    const result = await engine.analyze({ text: "anything" });
    expect(result.diagnostics).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.stage).toBe("validate");
  });

  it("awaits asynchronous adapter detection and exposes truncation context", async () => {
    let parsed = false;
    const asyncAdapter: DiagnosticAdapter = {
      id: "async-adapter",
      sourceKind: "shell",
      supportedTools: ["test-tool"],
      detect: async (_input, context) => {
        await Promise.resolve();
        return context.truncated;
      },
      parse: async () => {
        parsed = true;
        return [validDiagnostic];
      },
    };

    const engine = new DiagnosticEngine([asyncAdapter]);
    const result = await engine.analyze({
      text: "bounded diagnostic output",
      truncated: true,
    });

    expect(parsed).toBe(true);
    expect(result.matchedAdapters).toEqual(["async-adapter"]);
    expect(result.diagnostics).toHaveLength(1);
  });

});
