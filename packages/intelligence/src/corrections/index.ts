import {
  EvidenceSuggestionSchema,
  type EvidenceSuggestion,
} from "@bugbanter/diagnostic-schema";

const MAX_SUGGESTION_COUNT = 1_000;

export interface CorrectionPreview {
  readonly description: string;
  readonly replacement: string;
  readonly confidence: number;
  readonly provenance: EvidenceSuggestion["provenance"];
  readonly applied: false;
}

export function createCorrectionPreviews(
  suggestions: readonly unknown[],
): CorrectionPreview[] {
  if (!Array.isArray(suggestions)) {
    throw new TypeError("suggestions must be an array");
  }
  if (suggestions.length > MAX_SUGGESTION_COUNT) {
    throw new RangeError(
      `suggestions must contain no more than ${MAX_SUGGESTION_COUNT} entries`,
    );
  }

  return suggestions.flatMap((input) => {
    const suggestion = EvidenceSuggestionSchema.parse(input);
    if (suggestion.replacement === undefined) {
      return [];
    }

    return [{
      description: suggestion.description,
      replacement: suggestion.replacement,
      confidence: suggestion.confidence,
      provenance: suggestion.provenance,
      applied: false as const,
    }];
  });
}