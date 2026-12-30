import {
  DiagnosticEventSchema,
  validateDiagnosticEvent,
  type DiagnosticEvent,
  type EvidenceSuggestion,
} from "@bugbanter/diagnostic-schema";

import {
  createTypoSuggestionsFromCandidates,
  type TypoSuggestionOptions,
} from "../suggestions/index.js";
import {
  findTypoCandidates,
  type TypoCandidate,
} from "../typo-detection/index.js";

export interface ContextAnalysisInput {
  readonly diagnostic: unknown;
  readonly unresolvedSymbol: string;
  readonly availableSymbols: readonly string[];
  readonly typoOptions?: TypoSuggestionOptions;
}

export interface ContextAnalysisResult {
  readonly diagnostic: DiagnosticEvent;
  readonly candidates: readonly TypoCandidate[];
  readonly suggestions: readonly EvidenceSuggestion[];
}

export function analyzeDiagnosticContext(
  input: ContextAnalysisInput,
): ContextAnalysisResult {
  if (typeof input !== "object" || input === null) {
    throw new TypeError("input must be an object");
  }

  const diagnostic = DiagnosticEventSchema.parse(input.diagnostic);
  if (diagnostic.category !== "undefined-symbol") {
    return { diagnostic, candidates: [], suggestions: [] };
  }

  const candidates = findTypoCandidates(
    input.unresolvedSymbol,
    input.availableSymbols,
    input.typoOptions,
  );
  const suggestions = createTypoSuggestionsFromCandidates(candidates, input.typoOptions);
  const knownReplacements = new Set(
    diagnostic.suggestions.flatMap((suggestion) =>
      suggestion.replacement === undefined ? [] : [suggestion.replacement],
    ),
  );
  const newSuggestions = suggestions.filter(
    (suggestion) =>
      suggestion.replacement !== undefined &&
      !knownReplacements.has(suggestion.replacement),
  );

  return {
    diagnostic: validateDiagnosticEvent({
      ...diagnostic,
      suggestions: [...diagnostic.suggestions, ...newSuggestions],
    }),
    candidates,
    suggestions: newSuggestions,
  };
}