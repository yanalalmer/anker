import type { ReviewAction } from "../actions";
import { DEFAULT_REVIEWER_NAME } from "../actions";
import {
  addVerifiedField,
  appendAudit,
  nextProvenanceForField,
} from "../helpers";
import type { ReviewRecordState } from "../types";

export function handleApplyAiProposal(
  state: ReviewRecordState,
  action: Extract<ReviewAction, { readonly type: "APPLY_AI_PROPOSAL" }>
): ReviewRecordState {
  const { payload, model, timestamp } = action;
  const normalizedProposed = payload.proposedValue.trim().toLowerCase();
  const isDuplicate = state.proposals.some(
    (item) =>
      item.id === payload.id ||
      (item.status === "pending" &&
        item.field === payload.field &&
        item.proposedValue.trim().toLowerCase() === normalizedProposed)
  );
  if (isDuplicate) {
    return state;
  }

  // Core invariant: never mutate committed field values when AI proposes an edit.
  return {
    ...state,
    auditLog: appendAudit(state, {
      action: "AI_PROPOSED",
      actor: { kind: "ai", model },
      field: payload.field,
      previousValue: state.fields[payload.field],
      proposedValue: payload.proposedValue,
      reason: payload.reason,
      sourceDocumentId: payload.sourceDocumentId,
      sourceQuote: payload.sourceQuote,
      targetId: payload.id,
      targetKind: "field_update",
      timestamp,
    }),
    fieldProvenance: {
      ...state.fieldProvenance,
      [payload.field]: "ai_proposed",
    },
    lastRunModel: model,
    proposals: [
      ...state.proposals,
      {
        createdAt: timestamp,
        currentValue: state.fields[payload.field],
        field: payload.field,
        id: payload.id,
        model,
        proposedValue: payload.proposedValue,
        reason: payload.reason,
        sourceDocumentId: payload.sourceDocumentId,
        sourceQuote: payload.sourceQuote,
        status: "pending",
      },
    ],
  };
}

export function handleProposalResolution(
  state: ReviewRecordState,
  proposalId: string,
  resolution: "approved" | "edited" | "rejected",
  timestamp: string,
  reviewer: string,
  editedValue?: string
): ReviewRecordState {
  const proposal = state.proposals.find(
    (item) => item.id === proposalId && item.status === "pending"
  );
  if (!proposal) {
    return state;
  }

  if (resolution === "rejected") {
    const updatedProposals = state.proposals.map((item) =>
      item.id === proposal.id
        ? { ...item, resolvedAt: timestamp, status: "rejected" as const }
        : item
    );
    return {
      ...state,
      auditLog: appendAudit(state, {
        action: "HUMAN_REJECTED",
        actor: { kind: "human", name: reviewer },
        field: proposal.field,
        finalValue: state.fields[proposal.field],
        previousValue: state.fields[proposal.field],
        proposedValue: proposal.proposedValue,
        reason: `Rejected AI proposal for ${proposal.field}; retained current value.`,
        sourceDocumentId: proposal.sourceDocumentId,
        sourceQuote: proposal.sourceQuote,
        targetId: proposal.id,
        targetKind: "field_update",
        timestamp,
      }),
      fieldProvenance: {
        ...state.fieldProvenance,
        [proposal.field]: nextProvenanceForField(
          updatedProposals,
          state.verifiedFields,
          proposal.field
        ),
      },
      proposals: updatedProposals,
    };
  }

  const finalValue =
    resolution === "edited"
      ? (editedValue?.trim() ?? "")
      : proposal.proposedValue;
  if (finalValue.length === 0) {
    return state;
  }

  const previousValue = state.fields[proposal.field];
  const verifiedFields = addVerifiedField(state.verifiedFields, proposal.field);

  return {
    ...state,
    auditLog: appendAudit(state, {
      action: resolution === "approved" ? "HUMAN_APPROVED" : "HUMAN_EDITED",
      actor: { kind: "human", name: reviewer },
      field: proposal.field,
      finalValue,
      previousValue,
      proposedValue: proposal.proposedValue,
      reason:
        resolution === "approved"
          ? `Approved AI proposal for ${proposal.field}.`
          : `Edited AI proposal for ${proposal.field} before applying.`,
      sourceDocumentId: proposal.sourceDocumentId,
      sourceQuote: proposal.sourceQuote,
      targetId: proposal.id,
      targetKind: "field_update",
      timestamp,
    }),
    fieldProvenance: {
      ...state.fieldProvenance,
      [proposal.field]: "human_verified",
    },
    fields: {
      ...state.fields,
      [proposal.field]: finalValue,
    },
    proposals: state.proposals.map((item) =>
      item.id === proposal.id
        ? {
            ...item,
            resolvedAt: timestamp,
            resolvedValue: finalValue,
            status: resolution,
          }
        : item
    ),
    verifiedFields,
  };
}

export function handleManualEditField(
  state: ReviewRecordState,
  action: Extract<ReviewAction, { readonly type: "MANUAL_EDIT_FIELD" }>
): ReviewRecordState {
  const previousValue = state.fields[action.field];
  if (previousValue === action.value) {
    return state;
  }
  const verifiedFields = addVerifiedField(state.verifiedFields, action.field);

  return {
    ...state,
    auditLog: appendAudit(state, {
      action: "HUMAN_EDITED",
      actor: {
        kind: "human",
        name: action.reviewer ?? DEFAULT_REVIEWER_NAME,
      },
      field: action.field,
      finalValue: action.value,
      previousValue,
      reason: `Reviewer manually updated ${action.field}.`,
      targetId: `manual-${action.field}`,
      targetKind: "field_update",
      timestamp: action.timestamp,
    }),
    fieldProvenance: {
      ...state.fieldProvenance,
      [action.field]: nextProvenanceForField(
        state.proposals,
        verifiedFields,
        action.field
      ),
    },
    fields: {
      ...state.fields,
      [action.field]: action.value,
    },
    verifiedFields,
  };
}
