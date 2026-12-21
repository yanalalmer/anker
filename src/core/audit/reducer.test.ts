import { describe, expect, it } from "vitest";
import { computeFinalizationGuardrail } from "#/core/audit/guardrail";
import { reviewStateReducer } from "#/core/audit/reducer";
import {
  draftFollowUpSchema,
  flagDiscrepancySchema,
  proposeFieldUpdateSchema,
} from "#/core/audit/schemas";
import type { ReviewRecordState } from "#/core/audit/types";

const TIMESTAMP = "2026-12-21T08:00:00.000Z";
const MODEL = "openai/gpt-4o-mini";

function createInitialReviewState(): ReviewRecordState {
  return {
    auditLog: [],
    discrepancies: [],
    draft: null,
    fieldProvenance: {
      amount: "submitted",
      category: "submitted",
      date: "submitted",
      status: "submitted",
      tax_id: "submitted",
      vendor: "submitted",
    },
    fields: {
      amount: "412.00",
      category: "Software & Subscriptions",
      date: "2026-12-16",
      status: "pending_review",
      tax_id: "FR48829103412",
      vendor: "Brasserie Nordique SAS",
    },
    finalizedAt: null,
    finalizedBy: null,
    lastRunModel: null,
    proposals: [],
    trace: [],
    verifiedFields: [],
  };
}

describe("audit payload schemas", () => {
  it("validates structured discrepancy, proposal, and follow-up payloads", () => {
    expect(
      flagDiscrepancySchema.safeParse({
        explanation: "Receipt total is €648.50",
        field: "amount",
        id: "disc-1",
        severity: "high",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
        title: "Amount mismatch",
      }).success
    ).toBe(true);

    expect(
      proposeFieldUpdateSchema.safeParse({
        currentValue: "412.00",
        field: "amount",
        id: "prop-1",
        proposedValue: "648.50",
        reason: "Match receipt TTC total",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      }).success
    ).toBe(true);

    const draftParsed = draftFollowUpSchema.parse({
      body: "Please share attendee list.",
      id: "draft-1",
      recipient: "  billing@vendor.eu  ",
      referencedIssues: ["disc-1"],
      subject: "Clarification needed",
    });
    expect(draftParsed.recipient).toBe("billing@vendor.eu");

    expect(
      proposeFieldUpdateSchema.safeParse({
        currentValue: "needs_clarification",
        field: "status",
        id: "prop-bad-status",
        proposedValue: "on_hold",
        reason: "Put on hold",
        sourceDocumentId: "pol-ap-09",
        sourceQuote: "placed on hold (needs_clarification)",
      }).success
    ).toBe(false);

    expect(
      proposeFieldUpdateSchema.safeParse({
        currentValue: "pending_review",
        field: "status",
        id: "prop-good-status",
        proposedValue: "needs_clarification",
        reason: "Put on hold",
        sourceDocumentId: "pol-ap-09",
        sourceQuote: "placed on hold (needs_clarification)",
      }).success
    ).toBe(true);

    expect(
      draftFollowUpSchema.safeParse({
        body: "Body",
        id: "draft-invalid",
        recipient: "not-an-email",
        referencedIssues: ["disc-1"],
        subject: "Subject",
      }).success
    ).toBe(false);
  });
});

describe("reviewStateReducer — field proposals & provenance", () => {
  it("never mutates committed field values when AI proposes an update and ignores duplicate IDs", () => {
    const initial = createInitialReviewState();
    const afterProposal = reviewStateReducer(initial, {
      model: MODEL,
      payload: {
        currentValue: "412.00",
        field: "amount",
        id: "prop-amount",
        proposedValue: "648.50",
        reason: "Receipt gross total is €648.50.",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_PROPOSAL",
    });

    expect(afterProposal.fields.amount).toBe("412.00");
    expect(afterProposal.fieldProvenance.amount).toBe("ai_proposed");
    expect(afterProposal.proposals).toHaveLength(1);
    expect(afterProposal.auditLog).toHaveLength(1);
    expect(afterProposal.auditLog[0]?.action).toBe("AI_PROPOSED");

    const duplicate = reviewStateReducer(afterProposal, {
      model: MODEL,
      payload: {
        currentValue: "412.00",
        field: "amount",
        id: "prop-amount",
        proposedValue: "999.00",
        reason: "Duplicate ID",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_PROPOSAL",
    });
    expect(duplicate).toBe(afterProposal);

    const semanticDuplicate = reviewStateReducer(afterProposal, {
      model: MODEL,
      payload: {
        currentValue: "412.00",
        field: "amount",
        id: "prop-amount-2",
        proposedValue: " 648.50 ",
        reason: "Semantic duplicate on re-run",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_PROPOSAL",
    });
    expect(semanticDuplicate).toBe(afterProposal);
  });

  it("applies proposed value and marks human_verified on APPROVE_PROPOSAL", () => {
    const withProposal = reviewStateReducer(createInitialReviewState(), {
      model: MODEL,
      payload: {
        currentValue: "412.00",
        field: "amount",
        id: "prop-amount",
        proposedValue: "648.50",
        reason: "Match receipt TTC.",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_PROPOSAL",
    });

    const approved = reviewStateReducer(withProposal, {
      proposalId: "prop-amount",
      reviewer: "Anna Meier",
      timestamp: TIMESTAMP,
      type: "APPROVE_PROPOSAL",
    });

    expect(approved.fields.amount).toBe("648.50");
    expect(approved.fieldProvenance.amount).toBe("human_verified");
    expect(approved.verifiedFields).toContain("amount");
    expect(approved.proposals[0]?.status).toBe("approved");
    expect(approved.auditLog.at(-1)).toMatchObject({
      action: "HUMAN_APPROVED",
      actor: { kind: "human", name: "Anna Meier" },
      finalValue: "648.50",
      previousValue: "412.00",
    });
  });

  it("supports EDIT_PROPOSAL with trimmed value and ignores blank or unknown proposals", () => {
    const withProposal = reviewStateReducer(createInitialReviewState(), {
      model: MODEL,
      payload: {
        currentValue: "412.00",
        field: "amount",
        id: "prop-amount",
        proposedValue: "648.50",
        reason: "Match receipt TTC.",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_PROPOSAL",
    });

    expect(
      reviewStateReducer(withProposal, {
        editedValue: "   ",
        proposalId: "prop-amount",
        timestamp: TIMESTAMP,
        type: "EDIT_PROPOSAL",
      })
    ).toBe(withProposal);

    expect(
      reviewStateReducer(withProposal, {
        proposalId: "missing-id",
        timestamp: TIMESTAMP,
        type: "APPROVE_PROPOSAL",
      })
    ).toBe(withProposal);

    const edited = reviewStateReducer(withProposal, {
      editedValue: " 503.50 ",
      proposalId: "prop-amount",
      timestamp: TIMESTAMP,
      type: "EDIT_PROPOSAL",
    });

    expect(edited.fields.amount).toBe("503.50");
    expect(edited.fieldProvenance.amount).toBe("human_verified");
    expect(edited.proposals[0]?.resolvedValue).toBe("503.50");
    expect(edited.auditLog.at(-1)?.action).toBe("HUMAN_EDITED");
  });

  it("restores submitted or human_verified provenance appropriately on REJECT_PROPOSAL and MANUAL_EDIT_FIELD", () => {
    const initial = createInitialReviewState();

    // No-op manual edit when value is identical
    expect(
      reviewStateReducer(initial, {
        field: "vendor",
        timestamp: TIMESTAMP,
        type: "MANUAL_EDIT_FIELD",
        value: "Brasserie Nordique SAS",
      })
    ).toBe(initial);

    // Rejecting a proposal on an unverified field restores "submitted"
    const proposedUnverified = reviewStateReducer(initial, {
      model: MODEL,
      payload: {
        currentValue: "Software & Subscriptions",
        field: "category",
        id: "prop-cat",
        proposedValue: "Client Entertainment & Meals",
        reason: "Restaurant receipt",
        sourceDocumentId: "pol-meals-04",
        sourceQuote: "Client Entertainment & Meals",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_PROPOSAL",
    });
    const rejectedUnverified = reviewStateReducer(proposedUnverified, {
      proposalId: "prop-cat",
      timestamp: TIMESTAMP,
      type: "REJECT_PROPOSAL",
    });
    expect(rejectedUnverified.fieldProvenance.category).toBe("submitted");

    // Manual edit while a pending proposal exists keeps "ai_proposed" until proposal is resolved, then flips to "human_verified"
    const manuallyEditedWhilePending = reviewStateReducer(proposedUnverified, {
      field: "category",
      timestamp: TIMESTAMP,
      type: "MANUAL_EDIT_FIELD",
      value: "Travel & Lodging",
    });
    expect(manuallyEditedWhilePending.fieldProvenance.category).toBe(
      "ai_proposed"
    );

    const rejectedAfterManualVerify = reviewStateReducer(
      manuallyEditedWhilePending,
      {
        proposalId: "prop-cat",
        timestamp: TIMESTAMP,
        type: "REJECT_PROPOSAL",
      }
    );
    expect(rejectedAfterManualVerify.fieldProvenance.category).toBe(
      "human_verified"
    );
    expect(rejectedAfterManualVerify.fields.category).toBe("Travel & Lodging");
  });
});

describe("reviewStateReducer — discrepancies, drafts, trace, and finalization guardrail", () => {
  it("tracks trace resets/upserts and clarification email draft lifecycle", () => {
    let state = createInitialReviewState();

    // Draft actions before any draft exists are safe no-ops
    expect(
      reviewStateReducer(state, {
        timestamp: TIMESTAMP,
        type: "APPROVE_DRAFT",
      })
    ).toBe(state);

    state = reviewStateReducer(state, {
      model: MODEL,
      step: {
        detail: "Connecting...",
        label: "Connect",
        status: "running",
        stepId: "step-1",
        timestamp: TIMESTAMP,
      },
      type: "RECORD_TRACE_STEP",
    });
    state = reviewStateReducer(state, {
      model: MODEL,
      step: {
        detail: "Connected",
        label: "Connect",
        status: "completed",
        stepId: "step-1",
        timestamp: TIMESTAMP,
      },
      type: "RECORD_TRACE_STEP",
    });
    expect(state.trace).toHaveLength(1);
    expect(state.trace[0]?.status).toBe("completed");

    state = reviewStateReducer(state, {
      model: MODEL,
      type: "RESET_TRACE",
    });
    expect(state.trace).toHaveLength(0);

    state = reviewStateReducer(state, {
      model: MODEL,
      payload: {
        body: "Initial body",
        id: "draft-1",
        recipient: "vendor@example.eu",
        referencedIssues: ["disc-1"],
        subject: "Initial subject",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_DRAFT",
    });
    expect(state.draft?.status).toBe("pending");

    state = reviewStateReducer(state, {
      body: "Updated body",
      recipient: "finance@example.eu",
      subject: "Updated subject",
      timestamp: TIMESTAMP,
      type: "UPDATE_DRAFT",
    });
    expect(state.draft?.subject).toBe("Updated subject");

    state = reviewStateReducer(state, {
      timestamp: TIMESTAMP,
      type: "APPROVE_DRAFT",
    });
    expect(state.draft?.status).toBe("approved");

    // Repeated approve is idempotent
    expect(
      reviewStateReducer(state, {
        timestamp: TIMESTAMP,
        type: "APPROVE_DRAFT",
      })
    ).toBe(state);

    const rejectedDraft = reviewStateReducer(state, {
      timestamp: TIMESTAMP,
      type: "REJECT_DRAFT",
    });
    expect(rejectedDraft.draft?.status).toBe("rejected");
  });

  it("blocks finalization until high-severity discrepancies and pending proposals are resolved, then locks state", () => {
    let state = createInitialReviewState();

    // Add one high-severity discrepancy, one medium advisory discrepancy, and one pending proposal
    state = reviewStateReducer(state, {
      model: MODEL,
      payload: {
        explanation: "Alcohol cap exceeded",
        field: "policy_compliance",
        id: "disc-high",
        severity: "high",
        sourceDocumentId: "pol-meals-04",
        sourceQuote: "alcohol spend may not exceed €80.00",
        title: "Alcohol cap violation",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_DISCREPANCY",
    });

    // Duplicate discrepancy ID and semantic title+field duplicates are ignored
    expect(
      reviewStateReducer(state, {
        model: MODEL,
        payload: {
          explanation: "Duplicate",
          field: "policy_compliance",
          id: "disc-high",
          severity: "high",
          sourceDocumentId: "pol-meals-04",
          sourceQuote: "alcohol spend may not exceed €80.00",
          title: "Duplicate",
        },
        timestamp: TIMESTAMP,
        type: "APPLY_AI_DISCREPANCY",
      })
    ).toBe(state);

    expect(
      reviewStateReducer(state, {
        model: MODEL,
        payload: {
          explanation: "Re-run semantic duplicate",
          field: "policy_compliance",
          id: "disc-high-2",
          severity: "high",
          sourceDocumentId: "pol-meals-04",
          sourceQuote: "alcohol spend may not exceed €80.00",
          title: "  alcohol cap violation  ",
        },
        timestamp: TIMESTAMP,
        type: "APPLY_AI_DISCREPANCY",
      })
    ).toBe(state);

    state = reviewStateReducer(state, {
      model: MODEL,
      payload: {
        explanation: "Minor formatting note",
        field: "vendor",
        id: "disc-medium",
        severity: "medium",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "BRASSERIE NORDIQUE SAS",
        title: "Advisory note",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_DISCREPANCY",
    });

    state = reviewStateReducer(state, {
      model: MODEL,
      payload: {
        currentValue: "412.00",
        field: "amount",
        id: "prop-1",
        proposedValue: "648.50",
        reason: "Match TTC",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      },
      timestamp: TIMESTAMP,
      type: "APPLY_AI_PROPOSAL",
    });

    const blockedGuardrail = computeFinalizationGuardrail(state);
    expect(blockedGuardrail).toEqual({
      blockingCount: 2,
      blockingReasons: [
        "1 pending AI field proposal requires review.",
        "1 high-severity discrepancy remains open.",
      ],
      canFinalize: false,
      openAdvisoryFlagCount: 1,
      pendingProposalCount: 1,
      unresolvedHighSeverityCount: 1,
    });

    // Attempting to finalize while blocked is a no-op
    expect(
      reviewStateReducer(state, {
        outcome: "approved",
        timestamp: TIMESTAMP,
        type: "FINALIZE_INVOICE",
      })
    ).toBe(state);

    // Resolve the high-severity discrepancy and approve the proposal (advisory medium flag can stay open)
    state = reviewStateReducer(state, {
      discrepancyId: "disc-high",
      resolution: "resolved",
      timestamp: TIMESTAMP,
      type: "RESOLVE_DISCREPANCY",
    });
    // Resolving an already-resolved discrepancy is a no-op
    expect(
      reviewStateReducer(state, {
        discrepancyId: "disc-high",
        resolution: "dismissed",
        timestamp: TIMESTAMP,
        type: "RESOLVE_DISCREPANCY",
      })
    ).toBe(state);

    state = reviewStateReducer(state, {
      proposalId: "prop-1",
      timestamp: TIMESTAMP,
      type: "APPROVE_PROPOSAL",
    });

    expect(computeFinalizationGuardrail(state).canFinalize).toBe(true);

    // Finalize as rejected
    const finalizedRejected = reviewStateReducer(state, {
      outcome: "rejected",
      reviewer: "Senior Auditor",
      timestamp: TIMESTAMP,
      type: "FINALIZE_INVOICE",
    });
    expect(finalizedRejected.fields.status).toBe("rejected");
    expect(finalizedRejected.finalizedBy).toBe("Senior Auditor");
    expect(finalizedRejected.auditLog.at(-1)).toMatchObject({
      action: "HUMAN_REJECTED",
      targetKind: "invoice_finalization",
    });

    // Finalize as approved and verify post-finalization immutability lock
    const finalizedApproved = reviewStateReducer(state, {
      outcome: "approved",
      timestamp: TIMESTAMP,
      type: "FINALIZE_INVOICE",
    });
    expect(finalizedApproved.fields.status).toBe("approved");
    expect(
      computeFinalizationGuardrail(finalizedApproved).blockingReasons
    ).toContain("Invoice is already finalized.");

    // Any subsequent mutation after finalization must be ignored
    const attemptedPostFinalizeMutation = reviewStateReducer(
      finalizedApproved,
      {
        field: "amount",
        timestamp: TIMESTAMP,
        type: "MANUAL_EDIT_FIELD",
        value: "1.00",
      }
    );
    expect(attemptedPostFinalizeMutation).toBe(finalizedApproved);
  });
});
