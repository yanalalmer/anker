import type { DiscrepancySeverity, EditableProposalField } from "./schemas";

export type AuditAction =
  "AI_PROPOSED" | "HUMAN_APPROVED" | "HUMAN_EDITED" | "HUMAN_REJECTED";

export type AuditActor =
  | {
      readonly kind: "ai";
      readonly model: string;
    }
  | {
      readonly kind: "human";
      readonly name: string;
    };

export type AuditTargetKind =
  "field_update" | "discrepancy" | "follow_up_draft" | "invoice_finalization";

export interface AuditEntry {
  readonly action: AuditAction;
  readonly actor: AuditActor;
  readonly field?: string;
  readonly finalValue?: string;
  readonly id: string;
  readonly previousValue?: string;
  readonly proposedValue?: string;
  readonly reason: string;
  readonly sourceDocumentId?: string;
  readonly sourceQuote?: string;
  readonly targetId: string;
  readonly targetKind: AuditTargetKind;
  readonly timestamp: string;
}

export type FieldProvenance = "submitted" | "ai_proposed" | "human_verified";

export type ProposalResolutionStatus =
  "pending" | "approved" | "edited" | "rejected";

export interface ProposalRecord {
  readonly createdAt: string;
  readonly currentValue: string;
  readonly field: EditableProposalField;
  readonly id: string;
  readonly model: string;
  readonly proposedValue: string;
  readonly reason: string;
  readonly resolvedAt?: string;
  readonly resolvedValue?: string;
  readonly sourceDocumentId: string;
  readonly sourceQuote: string;
  readonly status: ProposalResolutionStatus;
}

export type DiscrepancyResolutionStatus = "open" | "resolved" | "dismissed";

export interface DiscrepancyRecord {
  readonly createdAt: string;
  readonly explanation: string;
  readonly field: string;
  readonly id: string;
  readonly model: string;
  readonly resolvedAt?: string;
  readonly severity: DiscrepancySeverity;
  readonly sourceDocumentId: string;
  readonly sourceQuote: string;
  readonly status: DiscrepancyResolutionStatus;
  readonly title: string;
}

export type FollowUpDraftStatus = "pending" | "approved" | "rejected";

export interface FollowUpDraftRecord {
  readonly body: string;
  readonly createdAt: string;
  readonly id: string;
  readonly model: string;
  readonly recipient: string;
  readonly referencedIssues: readonly string[];
  readonly status: FollowUpDraftStatus;
  readonly subject: string;
  readonly updatedAt: string;
}

export interface ExecutionTraceEntry {
  readonly detail: string;
  readonly documentId?: string;
  readonly label: string;
  readonly status: "running" | "completed";
  readonly stepId: string;
  readonly timestamp: string;
}

export interface ReviewableFields {
  readonly amount: string;
  readonly category: string;
  readonly date: string;
  readonly status: string;
  readonly tax_id: string;
  readonly vendor: string;
}

export type ReviewableFieldKey = keyof ReviewableFields;

export interface ReviewRecordState {
  readonly auditLog: readonly AuditEntry[];
  readonly discrepancies: readonly DiscrepancyRecord[];
  readonly draft: FollowUpDraftRecord | null;
  readonly fieldProvenance: Readonly<
    Record<ReviewableFieldKey, FieldProvenance>
  >;
  readonly fields: ReviewableFields;
  readonly finalizedAt: string | null;
  readonly finalizedBy: string | null;
  readonly lastRunModel: string | null;
  readonly proposals: readonly ProposalRecord[];
  readonly trace: readonly ExecutionTraceEntry[];
  readonly verifiedFields: readonly ReviewableFieldKey[];
}

export interface FinalizationGuardrail {
  readonly blockingCount: number;
  readonly blockingReasons: readonly string[];
  readonly canFinalize: boolean;
  readonly openAdvisoryFlagCount: number;
  readonly pendingProposalCount: number;
  readonly unresolvedHighSeverityCount: number;
}
