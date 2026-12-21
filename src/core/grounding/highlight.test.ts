import { describe, expect, it } from "vitest";
import { buildHighlightedSegments } from "#/core/grounding/highlight";

const SAMPLE_INVOICE = [
  "VENDOR INVOICE — BRASSERIE NORDIQUE SAS",
  "Itemized Charges:",
  "  - Tasting Menu (4 covers × €112.00): €448.00",
  "  - Vintage Bordeaux (2 bottles):   €145.00",
  "Total TTC: €648.50",
].join("\n");

describe("buildHighlightedSegments", () => {
  it("highlights an exact verbatim quote in the middle of a document", () => {
    const result = buildHighlightedSegments(
      SAMPLE_INVOICE,
      "Total TTC: €648.50"
    );

    expect(result.found).toBe(true);
    expect(result.matchMode).toBe("exact");
    expect(result.segments).toHaveLength(2);
    expect(result.segments[1]).toEqual({
      highlighted: true,
      start: SAMPLE_INVOICE.indexOf("Total TTC: €648.50"),
      text: "Total TTC: €648.50",
    });
    expect(result.segments.map((segment) => segment.text).join("")).toBe(
      SAMPLE_INVOICE
    );
  });

  it("highlights exact matches at the very start and end boundaries", () => {
    const fullMatch = buildHighlightedSegments("POL-SW-01", "POL-SW-01");
    expect(fullMatch).toEqual({
      found: true,
      matchMode: "exact",
      segments: [{ highlighted: true, start: 0, text: "POL-SW-01" }],
    });

    const prefixMatch = buildHighlightedSegments(
      "POL-SW-01: Fast-track",
      "POL-SW-01"
    );
    expect(prefixMatch.segments).toEqual([
      { highlighted: true, start: 0, text: "POL-SW-01" },
      { highlighted: false, start: 9, text: ": Fast-track" },
    ]);
  });

  it("matches quotes across collapsed whitespace and newlines while preserving original formatting", () => {
    const llmCollapsedQuote =
      "- Tasting Menu (4 covers × €112.00): €448.00 - Vintage Bordeaux (2 bottles): €145.00";

    const result = buildHighlightedSegments(SAMPLE_INVOICE, llmCollapsedQuote);

    expect(result.found).toBe(true);
    expect(result.matchMode).toBe("normalized");

    const highlightedSegment = result.segments.find(
      (segment) => segment.highlighted
    );
    expect(highlightedSegment?.text).toBe(
      "- Tasting Menu (4 covers × €112.00): €448.00\n  - Vintage Bordeaux (2 bottles):   €145.00"
    );
    expect(result.segments.map((segment) => segment.text).join("")).toBe(
      SAMPLE_INVOICE
    );
  });

  it("handles leading and trailing whitespace in both source text and quote", () => {
    const paddedSource = "   \n  VAT ID:   DE319482710  \n ";
    const result = buildHighlightedSegments(
      paddedSource,
      "  VAT ID: DE319482710  "
    );

    expect(result.found).toBe(true);
    expect(result.matchMode).toBe("normalized");
    expect(result.segments.find((segment) => segment.highlighted)?.text).toBe(
      "VAT ID:   DE319482710"
    );
    expect(result.segments.map((segment) => segment.text).join("")).toBe(
      paddedSource
    );
  });

  it("strips extra surrounding quotation marks emitted by LLMs before matching", () => {
    const doubleQuoted = buildHighlightedSegments(
      SAMPLE_INVOICE,
      '"Total TTC: €648.50"'
    );
    expect(doubleQuoted.found).toBe(true);
    expect(doubleQuoted.matchMode).toBe("exact");
    expect(
      doubleQuoted.segments.find((segment) => segment.highlighted)?.text
    ).toBe("Total TTC: €648.50");

    const smartQuoted = buildHighlightedSegments(
      SAMPLE_INVOICE,
      "“Total TTC: €648.50”"
    );
    expect(smartQuoted.found).toBe(true);
    expect(smartQuoted.matchMode).toBe("exact");
  });

  it("falls back safely without throwing when a quote is not present verbatim", () => {
    const result = buildHighlightedSegments(
      SAMPLE_INVOICE,
      "Paraphrased summary that does not exist in source"
    );

    expect(result).toEqual({
      found: false,
      matchMode: "none",
      segments: [{ highlighted: false, start: 0, text: SAMPLE_INVOICE }],
    });
  });

  it("returns unhighlighted output when sourceText or quote is empty or nullish", () => {
    expect(buildHighlightedSegments(SAMPLE_INVOICE, "")).toEqual({
      found: false,
      matchMode: "none",
      segments: [{ highlighted: false, start: 0, text: SAMPLE_INVOICE }],
    });
    expect(buildHighlightedSegments(SAMPLE_INVOICE, "   ")).toEqual({
      found: false,
      matchMode: "none",
      segments: [{ highlighted: false, start: 0, text: SAMPLE_INVOICE }],
    });
    expect(buildHighlightedSegments(SAMPLE_INVOICE, null)).toEqual({
      found: false,
      matchMode: "none",
      segments: [{ highlighted: false, start: 0, text: SAMPLE_INVOICE }],
    });
    expect(buildHighlightedSegments("", "Total")).toEqual({
      found: false,
      matchMode: "none",
      segments: [{ highlighted: false, start: 0, text: "" }],
    });
  });
});
