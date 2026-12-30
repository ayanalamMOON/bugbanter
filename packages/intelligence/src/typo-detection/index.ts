const MAX_IDENTIFIER_LENGTH = 256;
const MAX_SYMBOL_COUNT = 5_000;
const IDENTIFIER_PATTERN = /^[$_\p{ID_Start}][$\p{ID_Continue}]*$/u;

export interface TypoDetectionOptions {
  readonly minimumSimilarity?: number;
  readonly maxResults?: number;
}

export interface TypoCandidate {
  readonly symbol: string;
  readonly distance: number;
  readonly similarity: number;
  readonly confidence: number;
}

function isIdentifier(value: string): boolean {
  if (value.length > MAX_IDENTIFIER_LENGTH * 2) {
    return false;
  }
  const length = Array.from(value).length;
  return (
    length > 0 &&
    length <= MAX_IDENTIFIER_LENGTH &&
    IDENTIFIER_PATTERN.test(value)
  );
}

function defaultMaximumDistance(length: number): number {
  if (length <= 4) {
    return 1;
  }
  if (length <= 9) {
    return 2;
  }
  return 3;
}

function boundedOptimalStringAlignmentDistance(
  left: readonly string[],
  right: readonly string[],
  limit: number,
): number | undefined {
  if (Math.abs(left.length - right.length) > limit) {
    return undefined;
  }

  const cutoff = limit + 1;
  const width = right.length + 1;
  let previous = new Int16Array(width);
  let current = new Int16Array(width);
  let beforePrevious: Int16Array | undefined;

  for (let column = 0; column < width; column += 1) {
    previous[column] = column <= limit ? column : cutoff;
  }

  for (let row = 1; row <= left.length; row += 1) {
    const start = Math.max(1, row - limit);
    const end = Math.min(right.length, row + limit);
    current[0] = row <= limit ? row : cutoff;
    let rowMinimum = current[0];

    for (let column = start; column <= end; column += 1) {
      const deletion =
        Math.abs(row - 1 - column) <= limit
          ? previous[column] + 1
          : cutoff;
      const insertion =
        column > start
          ? current[column - 1] + 1
          : cutoff;
      const substitution =
        Math.abs(row - column) <= limit
          ? previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1)
          : cutoff;
      let distance = Math.min(deletion, insertion, substitution);

      if (
        beforePrevious !== undefined &&
        row > 1 &&
        column > 1 &&
        left[row - 1] === right[column - 2] &&
        left[row - 2] === right[column - 1]
      ) {
        distance = Math.min(distance, beforePrevious[column - 2] + 1);
      }

      current[column] = Math.min(distance, cutoff);
      rowMinimum = Math.min(rowMinimum, current[column]);
    }

    if (rowMinimum > limit) {
      return undefined;
    }

    const recycled = beforePrevious;
    beforePrevious = previous;
    previous = current;
    current = recycled ?? new Int16Array(width);
  }

  const distance = previous[right.length];
  return distance <= limit ? distance : undefined;
}

function validateOptions(options: TypoDetectionOptions): {
  minimumSimilarity: number;
  maxResults: number;
} {
  if (typeof options !== "object" || options === null) {
    throw new TypeError("options must be an object");
  }

  const minimumSimilarity =
    options.minimumSimilarity === undefined ? 0.62 : options.minimumSimilarity;
  const maxResults = options.maxResults === undefined ? 3 : options.maxResults;

  if (!Number.isFinite(minimumSimilarity) || minimumSimilarity < 0 || minimumSimilarity > 1) {
    throw new RangeError("minimumSimilarity must be a finite number between 0 and 1");
  }
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 10) {
    throw new RangeError("maxResults must be an integer between 1 and 10");
  }

  return { minimumSimilarity, maxResults };
}

export function findTypoCandidates(
  unresolvedSymbol: string,
  availableSymbols: readonly string[],
  options: TypoDetectionOptions = {},
): TypoCandidate[] {
  if (typeof unresolvedSymbol !== "string" || !isIdentifier(unresolvedSymbol)) {
    throw new TypeError("unresolvedSymbol must be a valid identifier of at most 256 characters");
  }
  if (!Array.isArray(availableSymbols)) {
    throw new TypeError("availableSymbols must be an array of identifiers");
  }
  if (availableSymbols.length > MAX_SYMBOL_COUNT) {
    throw new RangeError(`availableSymbols must contain no more than ${MAX_SYMBOL_COUNT} entries`);
  }

  const { minimumSimilarity, maxResults } = validateOptions(options);
  const unresolvedCharacters = Array.from(unresolvedSymbol);
  const maxDistance = defaultMaximumDistance(unresolvedCharacters.length);
  const candidates: TypoCandidate[] = [];
  const seen = new Set<string>([unresolvedSymbol]);

  for (const symbol of availableSymbols) {
    if (typeof symbol !== "string") {
      throw new TypeError("availableSymbols entries must be strings");
    }
    if (!isIdentifier(symbol) || seen.has(symbol)) {
      continue;
    }
    seen.add(symbol);

    const symbolCharacters = Array.from(symbol);
    const distance = boundedOptimalStringAlignmentDistance(
      unresolvedCharacters,
      symbolCharacters,
      maxDistance,
    );
    if (distance === undefined) {
      continue;
    }

    const similarity =
      1 - distance / Math.max(unresolvedCharacters.length, symbolCharacters.length);
    if (similarity < minimumSimilarity) {
      continue;
    }

    candidates.push({
      symbol,
      distance,
      similarity,
      confidence: Math.min(0.93, 0.9 - distance * 0.08 + similarity * 0.02),
    });
  }

  return candidates
    .sort(
      (left, right) =>
        right.similarity - left.similarity ||
        left.distance - right.distance ||
        (left.symbol < right.symbol ? -1 : left.symbol > right.symbol ? 1 : 0),
    )
    .slice(0, maxResults);
}