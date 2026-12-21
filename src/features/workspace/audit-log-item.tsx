import { Bot, User } from "lucide-react";
import { Badge } from "#/components/ui/badge";
import type { AuditEntry } from "#/core/audit/types";
import { formatClockTime } from "#/lib/time";

function getAuditBadgeVariant(
  action: AuditEntry["action"]
): "aiProposed" | "humanVerified" | "highSeverity" | "secondary" {
  switch (action) {
    case "AI_PROPOSED":
      return "aiProposed";
    case "HUMAN_APPROVED":
      return "humanVerified";
    case "HUMAN_REJECTED":
      return "highSeverity";
    case "HUMAN_EDITED":
      return "secondary";
    default:
      return "secondary";
  }
}

export function AuditLogItem({ entry }: { readonly entry: AuditEntry }) {
  const hasDiff =
    (entry.previousValue !== undefined ||
      entry.proposedValue !== undefined ||
      entry.finalValue !== undefined) &&
    Boolean(entry.field);

  return (
    <li className="border-border bg-background flex flex-col gap-1.5 rounded-md border p-2.5 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <Badge variant={getAuditBadgeVariant(entry.action)}>
          {entry.action}
        </Badge>
        <span className="text-muted-foreground font-mono text-[10px]">
          {formatClockTime(entry.timestamp)}
        </span>
      </div>

      <p className="text-foreground leading-snug">{entry.reason}</p>

      {hasDiff ? (
        <div className="bg-muted/50 flex flex-wrap items-center gap-1 rounded px-2 py-1 font-mono text-[10px]">
          <span className="text-muted-foreground">{entry.field}:</span>
          {entry.previousValue === undefined ? null : (
            <span className="text-muted-foreground">
              {entry.previousValue || "(empty)"}
            </span>
          )}
          {entry.proposedValue !== undefined &&
          entry.finalValue === undefined ? (
            <span className="text-ai-text">&rarr; {entry.proposedValue}</span>
          ) : null}
          {entry.finalValue === undefined ? null : (
            <span className="text-verified-text font-medium">
              &rarr; {entry.finalValue}
            </span>
          )}
        </div>
      ) : null}

      <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-[10px]">
        {entry.actor.kind === "ai" ? (
          <>
            <Bot className="size-3" />
            <span className="font-mono">{entry.actor.model}</span>
          </>
        ) : (
          <>
            <User className="size-3" />
            <span>{entry.actor.name}</span>
          </>
        )}
      </div>
    </li>
  );
}
