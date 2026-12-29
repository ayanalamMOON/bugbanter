import { describe, expect, it } from "vitest";

import {
  safeValidateDiagnosticEvent,
  validateDiagnosticEvent,
} from "./index.js";

const validEvent = {
  schemaVersion: "1.0",
  id: "python-nameerror-1",
  fingerprint: "python|nameerror|example.py|1",
  timestamp: "2026-12-29T09:07:02.109Z",
  source: {
    adapter: "python",
    sourceKind: "runtime",
    toolName: "python",
    toolVersion: "3.13",
    language: "python",
  },
  original: {
    message: "NameError: name 'missing_name' is not defined",
  },
  severity: "error",
  category: "undefined-symbol",
  location: {
    file: "example.py",
    line: 1,
    column: 7,
  },
  related: [],
  suggestions: [],
  classification: {
    confidence: 0.95,
    provenance: "native-code",
  },
};

describe("DiagnosticEventSchema", () => {
  it("validates a complete normalized diagnostic", () => {
    expect(validateDiagnosticEvent(validEvent)).toMatchObject(validEvent);
  });

  it("rejects malformed confidence and location values", () => {
    const invalidConfidence = safeValidateDiagnosticEvent({
      ...validEvent,
      classification: { confidence: 1.5, provenance: "heuristic" },
    });
    const invalidLocation = safeValidateDiagnosticEvent({
      ...validEvent,
      location: { line: -1 },
    });

    expect(invalidConfidence.success).toBe(false);
    expect(invalidLocation.success).toBe(false);
  });

  it("preserves unknown top-level fields for forward compatibility", () => {
    const result = validateDiagnosticEvent({
      ...validEvent,
      futureAdapterField: "preserved",
    });

    expect(result).toMatchObject({ futureAdapterField: "preserved" });
  });
});
