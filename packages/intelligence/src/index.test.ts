import { describe, expect, it } from "vitest";

import {
  analyzeDiagnosticContext,
  createCorrectionPreviews,
  createTypoSuggestions,
  explainDiagnostic,
  findTypoCandidates,
} from "./index.js";

const undefinedNameDiagnostic = {
  schemaVersion: "1.0",
  id: "event-1",
  fingerprint: "python|nameerror|sample.py|1",
  timestamp: "2026-12-30T10:00:00.000Z",
  source: {
    adapter: "python-diagnostics",
    sourceKind: "runtime",
    toolName: "python",
    language: "python",
  },
  original: {
    message: "NameError: name 'pritn' is not defined",
  },
  severity: "error",
  category: "undefined-symbol",
  location: { file: "sample.py", line: 1, column: 1 },
  related: [],
  suggestions: [],
  classification: { confidence: 0.95, provenance: "native-code" },
};

describe("typo detection", () => {
  it("ranks close visible identifiers and recognizes transposed characters", () => {
    expect(findTypoCandidates("pritn", ["print", "printf", "process"])).toMatchObject([
      { symbol: "print", distance: 1, similarity: 0.8 },
    ]);
    expect(findTypoCandidates("cat", ["car"])[0]).toMatchObject({
      symbol: "car",
      distance: 1,
    });
  });

  it("does not recommend a weak or ambiguous match", () => {
    expect(createTypoSuggestions("pring", ["print", "prong"])).toEqual([]);
    expect(createTypoSuggestions("totallyDifferent", ["print", "process"])).toEqual([]);
  });

  it("validates public inputs and bounds the candidate set", () => {
    expect(() => findTypoCandidates("not an identifier", [])).toThrow(TypeError);
    expect(() => findTypoCandidates("missing", Array(5_001).fill("symbol"))).toThrow(
      RangeError,
    );
    expect(() => findTypoCandidates("missing", [], { maxResults: 11 })).toThrow(
      RangeError,
    );
  });
});

describe("diagnostic context and correction previews", () => {
  it("adds one evidence-based spelling suggestion to an undefined-symbol event", () => {
    const result = analyzeDiagnosticContext({
      diagnostic: undefinedNameDiagnostic,
      unresolvedSymbol: "pritn",
      availableSymbols: ["print", "printf"],
    });

    expect(result.suggestions).toHaveLength(1);
    expect(result.suggestions[0]).toMatchObject({
      replacement: "print",
      provenance: "heuristic",
    });
    expect(result.diagnostic.suggestions).toEqual(result.suggestions);
    expect(undefinedNameDiagnostic.suggestions).toEqual([]);
  });

  it("does not add typo suggestions to diagnostics outside the undefined-symbol category", () => {
    const result = analyzeDiagnosticContext({
      diagnostic: { ...undefinedNameDiagnostic, category: "syntax" },
      unresolvedSymbol: "pritn",
      availableSymbols: ["print"],
    });

    expect(result.suggestions).toEqual([]);
    expect(result.diagnostic.category).toBe("syntax");
  });

  it("does not duplicate a replacement already supplied by the diagnostic source", () => {
    const originalSuggestion = {
      description: "Did you mean print?",
      replacement: "print",
      confidence: 0.9,
      provenance: "compiler",
    };
    const result = analyzeDiagnosticContext({
      diagnostic: {
        ...undefinedNameDiagnostic,
        suggestions: [originalSuggestion],
      },
      unresolvedSymbol: "pritn",
      availableSymbols: ["print"],
    });

    expect(result.suggestions).toEqual([]);
    expect(result.diagnostic.suggestions).toEqual([originalSuggestion]);
  });

  it("rejects malformed events and only returns unapplied previews for replacements", () => {
    expect(() =>
      analyzeDiagnosticContext({
        diagnostic: { ...undefinedNameDiagnostic, severity: "urgent" },
        unresolvedSymbol: "pritn",
        availableSymbols: ["print"],
      }),
    ).toThrow();

    expect(
      createCorrectionPreviews([
        { description: "Check scope.", confidence: 0.8, provenance: "rule" },
        {
          description: "Did you mean print?",
          replacement: "print",
          confidence: 0.9,
          provenance: "heuristic",
        },
      ]),
    ).toEqual([
      {
        description: "Did you mean print?",
        replacement: "print",
        confidence: 0.9,
        provenance: "heuristic",
        applied: false,
      },
    ]);
  });
});

describe("diagnostic explanations", () => {
  it("uses the normalized category, classifier confidence, and reported location", () => {
    expect(explainDiagnostic(undefinedNameDiagnostic)).toMatchObject({
      summary: "Diagnostic categorized as undefined-symbol.",
      confidence: 0.95,
      evidence: [
        "Category: undefined-symbol.",
        "Classification provenance: native-code.",
        "Reported location: sample.py:1:1.",
      ],
    });
  });
});
