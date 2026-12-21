import type { ReviewAction } from "../actions";
import { DEFAULT_REVIEWER_NAME } from "../actions";
import { computeFinalizationGuardrail } from "../guardrail";
import { addVerifiedField, appendAudit } from "../helpers";
import type { ReviewRecordState } from "../types";

export function handleRecordTraceStep(
  state: ReviewRecordState,
  action: Extract<ReviewAction, { readonly type: "RECORD_TRACE_STEP" }>
): ReviewRecordState {
  const existingIndex = state.trace.findIndex(
    (step) => step.stepId === action.step.stepId
  );
  const trace =
    existingIndex === -1
      ? [...state.trace, action.step]
      : state.trace.map((step, index) =>
          index === existingIndex ? action.step : step
        );

  return {
    ...state,
    lastRunModel: action.model,
    trace,
  };
}

export function handleFinalizeInvoice(
  state: ReviewRecordState,
  action: Extract<ReviewAction, { readonly type: "FINALIZE_INVOICE" }>
): ReviewRecordState {
  const guardrail = computeFinalizationGuardrail(state);
  if (!guardrail.canFinalize) {
    return state;
  }

  const reviewer = action.reviewer ?? DEFAULT_REVIEWER_NAME;
  return {
    ...state,
    auditLog: appendAudit(state, {
      action:
        action.outcome === "approved" ? "HUMAN_APPROVED" : "HUMAN_REJECTED",
      actor: { kind: "human", name: reviewer },
      field: "status",
      finalValue: action.outcome,
      previousValue: state.fields.status,
      reason: `Invoice finalized as ${action.outcome} after resolving all pending items.`,
      targetId: "finalization",
      targetKind: "invoice_finalization",
      timestamp: action.timestamp,
    }),
    fieldProvenance: {
      ...state.fieldProvenance,
      status: "human_verified",
    },
    fields: {
      ...state.fields,
      status: action.outcome,
    },
    finalizedAt: action.timestamp,
    finalizedBy: reviewer,
    verifiedFields: addVerifiedField(state.verifiedFields, "status"),
  };
}
