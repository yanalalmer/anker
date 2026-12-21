import { describe, expect, it } from "vitest";
import { reviewStateReducer } from "#/core/audit/reducer";
import { createSeedInvoices } from "#/domain/invoices/seed";
import {
  computeQueueMetrics,
  parseQueueSearch,
} from "#/features/queue/queue-metrics";

describe("parseQueueSearch", () => {
  it("keeps valid filter and sort parameters while omitting empty values", () => {
    expect(
      parseQueueSearch({
        q: "Brasserie",
        risk: "high",
        sortBy: "amount",
        sortDir: "desc",
        status: "pending_review",
      })
    ).toEqual({
      q: "Brasserie",
      risk: "high",
      sortBy: "amount",
      sortDir: "desc",
      status: "pending_review",
    });

    expect(parseQueueSearch({ q: "", status: "" })).toEqual({});
  });

  it("recovers gracefully when URL search contains invalid enum values or non-objects", () => {
    expect(
      parseQueueSearch({
        q: "INV-2026",
        risk: "critical-invalid",
        sortBy: "unknown-col",
        sortDir: "sideways",
      })
    ).toEqual({
      q: "INV-2026",
    });

    expect(parseQueueSearch(null)).toEqual({});
  });
});

describe("computeQueueMetrics", () => {
  it("aggregates total, open high-severity flags, pending AI proposals, and finalized invoices", () => {
    expect(computeQueueMetrics([])).toEqual({
      finalized: 0,
      highFlags: 0,
      pendingProposals: 0,
      total: 0,
    });

    const [first, second, third] = createSeedInvoices();
    if (!(first && second && third)) {
      throw new Error("Expected at least 3 seed invoices");
    }

    const finalizedFirst = {
      ...first,
      review: reviewStateReducer(first.review, {
        outcome: "approved",
        timestamp: "2026-12-21T09:15:00.000Z",
        type: "FINALIZE_INVOICE",
      }),
    };

    let secondReview = reviewStateReducer(second.review, {
      model: "openai/gpt-4o-mini",
      payload: {
        explanation: "Alcohol cap exceeded",
        field: "policy_compliance",
        id: "disc-high",
        severity: "high",
        sourceDocumentId: "pol-meals-04",
        sourceQuote: "alcohol spend may not exceed €80.00",
        title: "Alcohol cap",
      },
      timestamp: "2026-12-21T09:15:00.000Z",
      type: "APPLY_AI_DISCREPANCY",
    });
    // Medium discrepancy is advisory and should NOT increment highFlags
    secondReview = reviewStateReducer(secondReview, {
      model: "openai/gpt-4o-mini",
      payload: {
        explanation: "Advisory note",
        field: "vendor",
        id: "disc-med",
        severity: "medium",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "BRASSERIE NORDIQUE SAS",
        title: "Vendor note",
      },
      timestamp: "2026-12-21T09:15:00.000Z",
      type: "APPLY_AI_DISCREPANCY",
    });
    secondReview = reviewStateReducer(secondReview, {
      model: "openai/gpt-4o-mini",
      payload: {
        currentValue: "412.00",
        field: "amount",
        id: "prop-amt",
        proposedValue: "648.50",
        reason: "Match TTC",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      },
      timestamp: "2026-12-21T09:15:00.000Z",
      type: "APPLY_AI_PROPOSAL",
    });

    expect(
      computeQueueMetrics([
        finalizedFirst,
        { ...second, review: secondReview },
        third,
      ])
    ).toEqual({
      finalized: 1,
      highFlags: 1,
      pendingProposals: 1,
      total: 3,
    });
  });
});
