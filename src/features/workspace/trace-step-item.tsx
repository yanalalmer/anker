import { CheckCircle2, Loader2 } from "lucide-react";
import { useCallback } from "react";
import type { ExecutionTraceEntry } from "#/core/audit/types";
import { formatClockTime } from "#/lib/time";

export interface TraceStepItemProps {
  readonly onOpenDocument: (documentId: string) => void;
  readonly step: ExecutionTraceEntry;
}

export function TraceStepItem({ onOpenDocument, step }: TraceStepItemProps) {
  const handleOpen = useCallback(() => {
    if (step.documentId) {
      onOpenDocument(step.documentId);
    }
  }, [onOpenDocument, step.documentId]);

  return (
    <li className="border-border bg-background flex flex-col gap-1 rounded-md border p-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-foreground inline-flex items-center gap-1.5 font-medium">
          {step.status === "running" ? (
            <Loader2 className="text-ai-trace-text size-3 animate-spin" />
          ) : (
            <CheckCircle2 className="text-verified-text size-3" />
          )}
          {step.label}
        </span>
        <span className="text-muted-foreground font-mono text-[10px]">
          {formatClockTime(step.timestamp)}
        </span>
      </div>
      <p className="text-muted-foreground">{step.detail}</p>
      {step.documentId ? (
        <button
          className="text-foreground hover:text-muted-foreground w-fit font-mono text-[10px] underline underline-offset-2"
          onClick={handleOpen}
          type="button"
        >
          Open {step.documentId}
        </button>
      ) : null}
    </li>
  );
}
