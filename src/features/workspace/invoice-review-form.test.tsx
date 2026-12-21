import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { reviewStateReducer } from "#/core/audit/reducer";
import type { ReviewRecordState } from "#/core/audit/types";
import { createSeedInvoices } from "#/domain/invoices/seed";
import { InvoiceReviewForm } from "#/features/workspace/invoice-review-form";
import type { ActiveSourceHighlight } from "#/features/workspace/source-evidence-pane";

const TIMESTAMP = "2026-12-21T09:50:00.000Z";

function createSeededFlaggedReview(): ReviewRecordState {
  const seed = createSeedInvoices().find(
    (invoice) => invoice.id === "INV-2026-0148"
  );
  if (!seed) {
    throw new Error("Missing seed INV-2026-0148");
  }

  let state = reviewStateReducer(seed.review, {
    model: "openai/gpt-4o-mini",
    payload: {
      currentValue: "412.00",
      field: "amount",
      id: "prop-amount",
      proposedValue: "648.50",
      reason: "Submitted total does not match receipt TTC.",
      sourceDocumentId: "doc-148-receipt",
      sourceQuote: "Total TTC: €648.50",
    },
    timestamp: TIMESTAMP,
    type: "APPLY_AI_PROPOSAL",
  });

  state = reviewStateReducer(state, {
    model: "openai/gpt-4o-mini",
    payload: {
      explanation: "Alcohol spend €145.00 exceeds €80.00 cap.",
      field: "policy_compliance",
      id: "disc-alcohol",
      severity: "high",
      sourceDocumentId: "pol-meals-04",
      sourceQuote: "alcohol spend may not exceed €80.00",
      title: "Alcohol spend exceeds policy cap",
    },
    timestamp: TIMESTAMP,
    type: "APPLY_AI_DISCREPANCY",
  });

  return state;
}

function ReviewFormHarness({
  initialReview,
  onHighlightSource,
}: {
  readonly initialReview: ReviewRecordState;
  readonly onHighlightSource: (highlight: ActiveSourceHighlight) => void;
}) {
  const [review, setReview] = useState<ReviewRecordState>(initialReview);

  return (
    <InvoiceReviewForm
      activeHighlightQuote={null}
      onApproveProposal={(proposalId) =>
        setReview((current) =>
          reviewStateReducer(current, {
            proposalId,
            timestamp: TIMESTAMP,
            type: "APPROVE_PROPOSAL",
          })
        )
      }
      onEditProposal={(proposalId, editedValue) =>
        setReview((current) =>
          reviewStateReducer(current, {
            editedValue,
            proposalId,
            timestamp: TIMESTAMP,
            type: "EDIT_PROPOSAL",
          })
        )
      }
      onHighlightSource={onHighlightSource}
      onManualEditField={(field, value) =>
        setReview((current) =>
          reviewStateReducer(current, {
            field,
            timestamp: TIMESTAMP,
            type: "MANUAL_EDIT_FIELD",
            value,
          })
        )
      }
      onRejectProposal={(proposalId) =>
        setReview((current) =>
          reviewStateReducer(current, {
            proposalId,
            timestamp: TIMESTAMP,
            type: "REJECT_PROPOSAL",
          })
        )
      }
      onResolveDiscrepancy={(discrepancyId, resolution) =>
        setReview((current) =>
          reviewStateReducer(current, {
            discrepancyId,
            resolution,
            timestamp: TIMESTAMP,
            type: "RESOLVE_DISCREPANCY",
          })
        )
      }
      review={review}
    />
  );
}

describe("InvoiceReviewForm", () => {
  it("keeps input value untouched while AI proposal is pending and updates only on Accept", async () => {
    const user = userEvent.setup();
    const onHighlightSource = vi.fn();

    render(
      <ReviewFormHarness
        initialReview={createSeededFlaggedReview()}
        onHighlightSource={onHighlightSource}
      />
    );

    const amountInput = screen.getByLabelText("Invoice Amount (EUR)");
    expect(amountInput).toHaveValue("412.00");
    expect(screen.getByTestId("proposal-banner-amount")).toBeInTheDocument();
    expect(screen.getByText("AI Proposed")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View quote" }));
    expect(onHighlightSource).toHaveBeenCalledWith({
      documentId: "doc-148-receipt",
      field: "amount",
      label: "Proposed Invoice Amount (EUR) update",
      quote: "Total TTC: €648.50",
    });

    await user.click(
      screen.getByRole("button", { name: "Accept AI proposal for amount" })
    );

    expect(amountInput).toHaveValue("648.50");
    expect(
      screen.queryByTestId("proposal-banner-amount")
    ).not.toBeInTheDocument();
    expect(screen.getByText("Human Verified")).toBeInTheDocument();
  });

  it("supports inline Edit overrides, validation errors, and discrepancy resolution", async () => {
    const user = userEvent.setup();
    const onHighlightSource = vi.fn();

    render(
      <ReviewFormHarness
        initialReview={createSeededFlaggedReview()}
        onHighlightSource={onHighlightSource}
      />
    );

    // Override AI proposal with custom amount
    await user.click(
      screen.getByRole("button", { name: "Edit AI proposal for amount" })
    );
    const overrideInput = screen.getByRole("textbox", {
      name: "Override value for Invoice Amount (EUR)",
    });
    await user.clear(overrideInput);
    await user.type(overrideInput, "503.50");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByLabelText("Invoice Amount (EUR)")).toHaveValue("503.50");

    // Invalid VAT triggers alert
    const vatInput = screen.getByLabelText("EU VAT / Tax ID");
    await user.clear(vatInput);
    await user.type(vatInput, "invalid-vat");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a valid EU VAT ID"
    );

    // Resolve discrepancy
    expect(screen.getByText("1 high open")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark Resolved" }));
    expect(screen.queryByText("1 high open")).not.toBeInTheDocument();
    expect(screen.getByText("resolved")).toBeInTheDocument();
  });
});
