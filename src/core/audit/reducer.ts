import type { ReviewAction } from "./actions";
import { DEFAULT_REVIEWER_NAME } from "./actions";
import {
  handleApplyAiDiscrepancy,
  handleResolveDiscrepancy,
} from "./handlers/discrepancies";
import { handleApplyAiDraft, handleDraftAction } from "./handlers/drafts";
import {
  handleFinalizeInvoice,
  handleRecordTraceStep,
} from "./handlers/finalization";
import {
  handleApplyAiProposal,
  handleManualEditField,
  handleProposalResolution,
} from "./handlers/proposals";
import type { ReviewRecordState } from "./types";

export { DEFAULT_REVIEWER_NAME, type ReviewAction } from "./actions";

export function reviewStateReducer(
  state: ReviewRecordState,
  action: ReviewAction
): ReviewRecordState {
  if (state.finalizedAt !== null) {
    return state;
  }

  switch (action.type) {
    case "RESET_TRACE":
      return {
        ...state,
        lastRunModel: action.model,
        trace: [],
      };
    case "RECORD_TRACE_STEP":
      return handleRecordTraceStep(state, action);
    case "APPLY_AI_DISCREPANCY":
      return handleApplyAiDiscrepancy(state, action);
    case "RESOLVE_DISCREPANCY":
      return handleResolveDiscrepancy(state, action);
    case "APPLY_AI_PROPOSAL":
      return handleApplyAiProposal(state, action);
    case "APPROVE_PROPOSAL":
      return handleProposalResolution(
        state,
        action.proposalId,
        "approved",
        action.timestamp,
        action.reviewer ?? DEFAULT_REVIEWER_NAME
      );
    case "EDIT_PROPOSAL":
      return handleProposalResolution(
        state,
        action.proposalId,
        "edited",
        action.timestamp,
        action.reviewer ?? DEFAULT_REVIEWER_NAME,
        action.editedValue
      );
    case "REJECT_PROPOSAL":
      return handleProposalResolution(
        state,
        action.proposalId,
        "rejected",
        action.timestamp,
        action.reviewer ?? DEFAULT_REVIEWER_NAME
      );
    case "MANUAL_EDIT_FIELD":
      return handleManualEditField(state, action);
    case "APPLY_AI_DRAFT":
      return handleApplyAiDraft(state, action);
    case "UPDATE_DRAFT":
    case "APPROVE_DRAFT":
    case "REJECT_DRAFT":
      return handleDraftAction(state, action);
    case "FINALIZE_INVOICE":
      return handleFinalizeInvoice(state, action);
    default:
      return state;
  }
}
