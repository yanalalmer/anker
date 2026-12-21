import type {
  AuditEntry,
  FieldProvenance,
  ReviewableFieldKey,
  ReviewRecordState,
} from "./types";

export function appendAudit(
  state: ReviewRecordState,
  entry: Omit<AuditEntry, "id">
): readonly AuditEntry[] {
  return [
    ...state.auditLog,
    {
      ...entry,
      id: `aud-${state.auditLog.length + 1}-${entry.action.toLowerCase()}`,
    },
  ];
}

export function addVerifiedField(
  verifiedFields: readonly ReviewableFieldKey[],
  field: ReviewableFieldKey
): readonly ReviewableFieldKey[] {
  return verifiedFields.includes(field)
    ? verifiedFields
    : [...verifiedFields, field];
}

export function nextProvenanceForField(
  proposals: ReviewRecordState["proposals"],
  verifiedFields: readonly ReviewableFieldKey[],
  field: ReviewableFieldKey
): FieldProvenance {
  const hasPending = proposals.some(
    (proposal) => proposal.field === field && proposal.status === "pending"
  );
  if (hasPending) {
    return "ai_proposed";
  }
  return verifiedFields.includes(field) ? "human_verified" : "submitted";
}
