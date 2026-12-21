import type { ReviewAction } from "../actions";
import { DEFAULT_REVIEWER_NAME } from "../actions";
import { appendAudit } from "../helpers";
import type { ReviewRecordState } from "../types";

export function handleApplyAiDiscrepancy(
  state: ReviewRecordState,
  action: Extract<ReviewAction, { readonly type: "APPLY_AI_DISCREPANCY" }>
): ReviewRecordState {
  const { payload, model, timestamp } = action;
  const normalizedTitle = payload.title.trim().toLowerCase();
  const isDuplicate = state.discrepancies.some(
    (item) =>
      item.id === payload.id ||
      (item.status === "open" &&
        item.field === payload.field &&
        item.title.trim().toLowerCase() === normalizedTitle)
  );
  if (isDuplicate) {
    return state;
  }

  return {
    ...state,
    auditLog: appendAudit(state, {
      action: "AI_PROPOSED",
      actor: { kind: "ai", model },
      field: payload.field,
      reason: `${payload.title}: ${payload.explanation}`,
      sourceDocumentId: payload.sourceDocumentId,
      sourceQuote: payload.sourceQuote,
      targetId: payload.id,
      targetKind: "discrepancy",
      timestamp,
    }),
    discrepancies: [
      ...state.discrepancies,
      {
        createdAt: timestamp,
        explanation: payload.explanation,
        field: payload.field,
        id: payload.id,
        model,
        severity: payload.severity,
        sourceDocumentId: payload.sourceDocumentId,
        sourceQuote: payload.sourceQuote,
        status: "open",
        title: payload.title,
      },
    ],
    lastRunModel: model,
  };
}

export function handleResolveDiscrepancy(
  state: ReviewRecordState,
  action: Extract<ReviewAction, { readonly type: "RESOLVE_DISCREPANCY" }>
): ReviewRecordState {
  const discrepancy = state.discrepancies.find(
    (item) => item.id === action.discrepancyId && item.status === "open"
  );
  if (!discrepancy) {
    return state;
  }

  return {
    ...state,
    auditLog: appendAudit(state, {
      action:
        action.resolution === "resolved" ? "HUMAN_APPROVED" : "HUMAN_REJECTED",
      actor: {
        kind: "human",
        name: action.reviewer ?? DEFAULT_REVIEWER_NAME,
      },
      field: discrepancy.field,
      reason:
        action.resolution === "resolved"
          ? `Marked discrepancy "${discrepancy.title}" as resolved.`
          : `Dismissed discrepancy "${discrepancy.title}".`,
      sourceDocumentId: discrepancy.sourceDocumentId,
      sourceQuote: discrepancy.sourceQuote,
      targetId: discrepancy.id,
      targetKind: "discrepancy",
      timestamp: action.timestamp,
    }),
    discrepancies: state.discrepancies.map((item) =>
      item.id === discrepancy.id
        ? {
            ...item,
            resolvedAt: action.timestamp,
            status: action.resolution,
          }
        : item
    ),
  };
}
