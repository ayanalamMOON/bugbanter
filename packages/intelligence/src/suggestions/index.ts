import type { EvidenceSuggestion } from "@bugbanter/diagnostic-schema";

import {
  findTypoCandidates,
  type TypoCandidate,
  type TypoDetectionOptions,
} from "../typo-detection/index.js";

export interface TypoSuggestionOptions extends TypoDetectionOptions {
  readonly minimumConfidenceGap?: number;
}

export function createTypoSuggestionsFromCandidates(
  candidates: readonly TypoCandidate[],
  options: Pick<TypoSuggestionOptions, "minimumConfidenceGap"> = {},
): EvidenceSuggestion[] {
  if (typeof options !== "object" || options === null) {
    throw new TypeError("options must be an object");
  }

  const minimumConfidenceGap =
    options.minimumConfidenceGap === undefined ? 0.06 : options.minimumConfidenceGap;
  if (
    !Number.isFinite(minimumConfidenceGap) ||
    minimumConfidenceGap < 0 ||
    minimumConfidenceGap > 1
  ) {
    throw new RangeError("minimumConfidenceGap must be a finite number between 0 and 1");
  }

  const best = candidates[0];
  const second = candidates[1];

  if (
    best === undefined ||
    best.confidence < 0.75 ||
    (second !== undefined && best.confidence - second.confidence < minimumConfidenceGap)
  ) {
    return [];
  }

  return [{
    description: `The supplied symbol context contains a close spelling match: ${best.symbol}.`,
    replacement: best.symbol,
    confidence: best.confidence,
    provenance: "heuristic",
  }];
}

export function createTypoSuggestions(
  unresolvedSymbol: string,
  availableSymbols: readonly string[],
  options: TypoSuggestionOptions = {},
): EvidenceSuggestion[] {
  return createTypoSuggestionsFromCandidates(
    findTypoCandidates(unresolvedSymbol, availableSymbols, options),
    options,
  );
}