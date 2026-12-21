import type {
  DraftFollowUpPayload,
  FlagDiscrepancyPayload,
  ProposeFieldUpdatePayload,
} from "./schemas";
import type { ExecutionTraceEntry, ReviewableFieldKey } from "./types";

export const DEFAULT_REVIEWER_NAME = "Compliance Reviewer";

export type ReviewAction =
  | {
      readonly model: string;
      readonly step: ExecutionTraceEntry;
      readonly type: "RECORD_TRACE_STEP";
    }
  | {
      readonly model: string;
      readonly type: "RESET_TRACE";
    }
  | {
      readonly model: string;
      readonly payload: FlagDiscrepancyPayload;
      readonly timestamp: string;
      readonly type: "APPLY_AI_DISCREPANCY";
    }
  | {
      readonly model: string;
      readonly payload: ProposeFieldUpdatePayload;
      readonly timestamp: string;
      readonly type: "APPLY_AI_PROPOSAL";
    }
  | {
      readonly model: string;
      readonly payload: DraftFollowUpPayload;
      readonly timestamp: string;
      readonly type: "APPLY_AI_DRAFT";
    }
  | {
      readonly proposalId: string;
      readonly reviewer?: string;
      readonly timestamp: string;
      readonly type: "APPROVE_PROPOSAL";
    }
  | {
      readonly editedValue: string;
      readonly proposalId: string;
      readonly reviewer?: string;
      readonly timestamp: string;
      readonly type: "EDIT_PROPOSAL";
    }
  | {
      readonly proposalId: string;
      readonly reviewer?: string;
      readonly timestamp: string;
      readonly type: "REJECT_PROPOSAL";
    }
  | {
      readonly field: ReviewableFieldKey;
      readonly reviewer?: string;
      readonly timestamp: string;
      readonly type: "MANUAL_EDIT_FIELD";
      readonly value: string;
    }
  | {
      readonly discrepancyId: string;
      readonly resolution: "resolved" | "dismissed";
      readonly reviewer?: string;
      readonly timestamp: string;
      readonly type: "RESOLVE_DISCREPANCY";
    }
  | {
      readonly body: string;
      readonly recipient: string;
      readonly reviewer?: string;
      readonly subject: string;
      readonly timestamp: string;
      readonly type: "UPDATE_DRAFT";
    }
  | {
      readonly reviewer?: string;
      readonly timestamp: string;
      readonly type: "APPROVE_DRAFT";
    }
  | {
      readonly reviewer?: string;
      readonly timestamp: string;
      readonly type: "REJECT_DRAFT";
    }
  | {
      readonly outcome: "approved" | "rejected";
      readonly reviewer?: string;
      readonly timestamp: string;
      readonly type: "FINALIZE_INVOICE";
    };
