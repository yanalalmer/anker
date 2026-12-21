import { AlertTriangle, Check, FileSearch } from "lucide-react";
import { useCallback } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import type { DiscrepancyRecord } from "#/core/audit/types";
import type { ActiveSourceHighlight } from "./source-evidence-pane";

export interface DiscrepancyCardProps {
  readonly disabled: boolean;
  readonly discrepancy: DiscrepancyRecord;
  readonly isHighlighted: boolean;
  readonly onResolve: (
    discrepancyId: string,
    resolution: "resolved" | "dismissed"
  ) => void;
  readonly onSelectQuote: (highlight: ActiveSourceHighlight) => void;
}

function getSeverityBadgeVariant(
  severity: DiscrepancyRecord["severity"]
): "highSeverity" | "aiProposed" | "secondary" {
  if (severity === "high") {
    return "highSeverity";
  }
  if (severity === "medium") {
    return "aiProposed";
  }
  return "secondary";
}

export function DiscrepancyCard({
  disabled,
  discrepancy,
  isHighlighted,
  onResolve,
  onSelectQuote,
}: DiscrepancyCardProps) {
  const isOpen = discrepancy.status === "open";

  const handleSelectQuote = useCallback(() => {
    onSelectQuote({
      documentId: discrepancy.sourceDocumentId,
      field: discrepancy.field,
      label: discrepancy.title,
      quote: discrepancy.sourceQuote,
    });
  }, [discrepancy, onSelectQuote]);

  const handleMarkResolved = useCallback(() => {
    onResolve(discrepancy.id, "resolved");
  }, [discrepancy.id, onResolve]);

  const handleDismiss = useCallback(() => {
    onResolve(discrepancy.id, "dismissed");
  }, [discrepancy.id, onResolve]);

  return (
    <div
      className={
        isHighlighted
          ? "border-ai-border bg-ai-surface/60 ring-ai-border flex min-w-0 flex-col gap-2 overflow-hidden rounded-md border p-3 text-xs ring-1"
          : "border-border bg-background flex min-w-0 flex-col gap-2 overflow-hidden rounded-md border p-3 text-xs"
      }
      data-testid={`discrepancy-${discrepancy.id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <button
          className="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
          onClick={handleSelectQuote}
          type="button"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              className="capitalize"
              variant={getSeverityBadgeVariant(discrepancy.severity)}
            >
              {discrepancy.severity === "high" ? <AlertTriangle /> : null}
              {discrepancy.severity}
            </Badge>
            <span className="text-muted-foreground font-mono text-[10px]">
              {discrepancy.field}
            </span>
            {isOpen ? null : (
              <Badge variant="humanVerified">{discrepancy.status}</Badge>
            )}
          </div>
          <span className="text-foreground text-xs leading-snug font-semibold">
            {discrepancy.title}
          </span>
        </button>
      </div>

      <p className="text-muted-foreground text-[11px] leading-relaxed">
        {discrepancy.explanation}
      </p>

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pt-0.5">
        <button
          className="border-border bg-muted/50 text-foreground hover:bg-ai-surface inline-flex max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded border px-2 py-1 font-mono text-[10.5px] transition-colors"
          onClick={handleSelectQuote}
          type="button"
        >
          <FileSearch className="text-ai-text size-3 shrink-0" />
          <span className="min-w-0 truncate">
            &ldquo;{discrepancy.sourceQuote}&rdquo;
          </span>
        </button>

        {isOpen ? (
          <div className="flex items-center gap-1.5">
            <Button
              disabled={disabled}
              onClick={handleMarkResolved}
              size="sm"
              variant="outline"
            >
              <Check />
              Mark Resolved
            </Button>
            <Button
              disabled={disabled}
              onClick={handleDismiss}
              size="sm"
              variant="ghost"
            >
              Dismiss
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
