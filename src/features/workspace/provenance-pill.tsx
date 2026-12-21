import { CheckCircle2, Sparkles } from "lucide-react";
import { Badge } from "#/components/ui/badge";
import type { FieldProvenance } from "#/core/audit/types";

export function ProvenancePill({
  provenance,
}: {
  readonly provenance: FieldProvenance;
}) {
  if (provenance === "ai_proposed") {
    return (
      <Badge variant="aiProposed">
        <Sparkles />
        AI Proposed
      </Badge>
    );
  }
  if (provenance === "human_verified") {
    return (
      <Badge variant="humanVerified">
        <CheckCircle2 />
        Human Verified
      </Badge>
    );
  }
  return <Badge variant="secondary">Submitted</Badge>;
}
