import type { ReviewAction } from "../actions";
import { DEFAULT_REVIEWER_NAME } from "../actions";
import { appendAudit } from "../helpers";
import type { ReviewRecordState } from "../types";

export function handleApplyAiDraft(
  state: ReviewRecordState,
  action: Extract<ReviewAction, { readonly type: "APPLY_AI_DRAFT" }>
): ReviewRecordState {
  return {
    ...state,
    auditLog: appendAudit(state, {
      action: "AI_PROPOSED",
      actor: { kind: "ai", model: action.model },
      proposedValue: action.payload.subject,
      reason: `Drafted clarification email to ${action.payload.recipient} referencing ${action.payload.referencedIssues.join(", ")}.`,
      targetId: action.payload.id,
      targetKind: "follow_up_draft",
      timestamp: action.timestamp,
    }),
    draft: {
      body: action.payload.body,
      createdAt: action.timestamp,
      id: action.payload.id,
      model: action.model,
      recipient: action.payload.recipient,
      referencedIssues: [...action.payload.referencedIssues],
      status: "pending",
      subject: action.payload.subject,
      updatedAt: action.timestamp,
    },
    lastRunModel: action.model,
  };
}

export function handleDraftAction(
  state: ReviewRecordState,
  action: Extract<
    ReviewAction,
    { readonly type: "UPDATE_DRAFT" | "APPROVE_DRAFT" | "REJECT_DRAFT" }
  >
): ReviewRecordState {
  if (!state.draft) {
    return state;
  }
  const reviewer = action.reviewer ?? DEFAULT_REVIEWER_NAME;

  if (action.type === "UPDATE_DRAFT") {
    return {
      ...state,
      auditLog: appendAudit(state, {
        action: "HUMAN_EDITED",
        actor: { kind: "human", name: reviewer },
        finalValue: action.subject,
        previousValue: state.draft.subject,
        reason: "Edited clarification email draft content.",
        targetId: state.draft.id,
        targetKind: "follow_up_draft",
        timestamp: action.timestamp,
      }),
      draft: {
        ...state.draft,
        body: action.body,
        recipient: action.recipient,
        subject: action.subject,
        updatedAt: action.timestamp,
      },
    };
  }

  const targetStatus =
    action.type === "APPROVE_DRAFT" ? "approved" : "rejected";
  if (state.draft.status === targetStatus) {
    return state;
  }

  return {
    ...state,
    auditLog: appendAudit(state, {
      action: targetStatus === "approved" ? "HUMAN_APPROVED" : "HUMAN_REJECTED",
      actor: { kind: "human", name: reviewer },
      finalValue: targetStatus === "approved" ? state.draft.subject : undefined,
      reason:
        targetStatus === "approved"
          ? `Approved clarification email to ${state.draft.recipient} and marked ready to send.`
          : "Discarded AI-drafted clarification email.",
      targetId: state.draft.id,
      targetKind: "follow_up_draft",
      timestamp: action.timestamp,
    }),
    draft: {
      ...state.draft,
      status: targetStatus,
      updatedAt: action.timestamp,
    },
  };
}
