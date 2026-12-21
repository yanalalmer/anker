export interface HighlightSegment {
  readonly highlighted: boolean;
  readonly start: number;
  readonly text: string;
}

export type HighlightMatchMode = "exact" | "normalized" | "none";

export interface HighlightResult {
  readonly found: boolean;
  readonly matchMode: HighlightMatchMode;
  readonly segments: readonly HighlightSegment[];
}

interface NormalizedSourceMap {
  readonly normalized: string;
  readonly originalIndices: readonly number[];
}

const SINGLE_WHITESPACE_REGEX = /\s/u;
const COLLAPSED_WHITESPACE_REGEX = /\s+/gu;

const QUOTE_PAIRS: readonly (readonly [string, string])[] = [
  ['"', '"'],
  ["'", "'"],
  ["“", "”"],
  ["‘", "’"],
];

function stripWrappingQuotes(value: string): string {
  let current = value.trim();
  let changed = true;

  while (changed && current.length >= 2) {
    changed = false;
    for (const [open, close] of QUOTE_PAIRS) {
      if (current.startsWith(open) && current.endsWith(close)) {
        current = current
          .slice(open.length, current.length - close.length)
          .trim();
        changed = true;
        break;
      }
    }
  }

  return current;
}

function buildNormalizedSourceMap(sourceText: string): NormalizedSourceMap {
  const chars: string[] = [];
  const originalIndices: number[] = [];
  let previousWasWhitespace = false;

  for (let index = 0; index < sourceText.length; index += 1) {
    const char = sourceText[index] ?? "";
    const isWhitespace = SINGLE_WHITESPACE_REGEX.test(char);

    if (isWhitespace) {
      if (!previousWasWhitespace && chars.length > 0) {
        chars.push(" ");
        originalIndices.push(index);
      }
      previousWasWhitespace = true;
    } else {
      chars.push(char);
      originalIndices.push(index);
      previousWasWhitespace = false;
    }
  }

  return {
    normalized: chars.join("").trimEnd(),
    originalIndices,
  };
}

function sliceByRange(
  sourceText: string,
  start: number,
  end: number
): readonly HighlightSegment[] {
  const segments: HighlightSegment[] = [];

  if (start > 0) {
    segments.push({
      highlighted: false,
      start: 0,
      text: sourceText.slice(0, start),
    });
  }

  segments.push({
    highlighted: true,
    start,
    text: sourceText.slice(start, end),
  });

  if (end < sourceText.length) {
    segments.push({
      highlighted: false,
      start: end,
      text: sourceText.slice(end),
    });
  }

  return segments;
}

export function buildHighlightedSegments(
  sourceText: string,
  quote: string | null | undefined
): HighlightResult {
  const trimmedQuote = quote?.trim() ?? "";

  if (sourceText.length === 0 || trimmedQuote.length === 0) {
    return {
      found: false,
      matchMode: "none",
      segments: [{ highlighted: false, start: 0, text: sourceText }],
    };
  }

  const exactIndex = sourceText.indexOf(trimmedQuote);
  if (exactIndex !== -1) {
    return {
      found: true,
      matchMode: "exact",
      segments: sliceByRange(
        sourceText,
        exactIndex,
        exactIndex + trimmedQuote.length
      ),
    };
  }

  const candidateQuote = stripWrappingQuotes(trimmedQuote);
  if (candidateQuote.length === 0) {
    return {
      found: false,
      matchMode: "none",
      segments: [{ highlighted: false, start: 0, text: sourceText }],
    };
  }

  if (candidateQuote !== trimmedQuote) {
    const unwrappedExactIndex = sourceText.indexOf(candidateQuote);
    if (unwrappedExactIndex !== -1) {
      return {
        found: true,
        matchMode: "exact",
        segments: sliceByRange(
          sourceText,
          unwrappedExactIndex,
          unwrappedExactIndex + candidateQuote.length
        ),
      };
    }
  }

  const normalizedQuote = candidateQuote.replace(
    COLLAPSED_WHITESPACE_REGEX,
    " "
  );
  const { normalized, originalIndices } = buildNormalizedSourceMap(sourceText);
  const normalizedIndex = normalized.indexOf(normalizedQuote);

  if (normalizedIndex !== -1) {
    const start = originalIndices[normalizedIndex];
    const lastCharIndex =
      originalIndices[normalizedIndex + normalizedQuote.length - 1];

    if (start !== undefined && lastCharIndex !== undefined) {
      return {
        found: true,
        matchMode: "normalized",
        segments: sliceByRange(sourceText, start, lastCharIndex + 1),
      };
    }
  }

  return {
    found: false,
    matchMode: "none",
    segments: [{ highlighted: false, start: 0, text: sourceText }],
  };
}
