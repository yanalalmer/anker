import type { FinalizationGuardrail, ReviewRecordState } from "./types";

export function computeFinalizationGuardrail(
  state: ReviewRecordState
): FinalizationGuardrail {
  const pendingProposalCount = state.proposals.filter(
    (proposal) => proposal.status === "pending"
  ).length;

  const unresolvedHighSeverityCount = state.discrepancies.filter(
    (item) => item.severity === "high" && item.status === "open"
  ).length;

  const openAdvisoryFlagCount = state.discrepancies.filter(
    (item) => item.severity !== "high" && item.status === "open"
  ).length;

  const blockingReasons: string[] = [];

  if (state.finalizedAt) {
    blockingReasons.push("Invoice is already finalized.");
  }

  if (pendingProposalCount > 0) {
    blockingReasons.push(
      `${pendingProposalCount} pending AI field proposal${pendingProposalCount === 1 ? " requires" : "s require"} review.`
    );
  }

  if (unresolvedHighSeverityCount > 0) {
    blockingReasons.push(
      `${unresolvedHighSeverityCount} high-severity discrepanc${unresolvedHighSeverityCount === 1 ? "y remains" : "ies remain"} open.`
    );
  }

  const blockingCount = pendingProposalCount + unresolvedHighSeverityCount;

  return {
    blockingCount,
    blockingReasons,
    canFinalize: !state.finalizedAt && blockingCount === 0,
    openAdvisoryFlagCount,
    pendingProposalCount,
    unresolvedHighSeverityCount,
  };
}
