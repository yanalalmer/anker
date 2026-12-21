import { ArrowRight, Check, Edit3, FileSearch, X } from "lucide-react";
import type { ChangeEvent } from "react";
import { useCallback, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import type { ProposalRecord } from "#/core/audit/types";
import { formatInvoiceStatus } from "#/domain/invoices/schema";
import { FIELD_LABELS } from "./field-meta";
import type { ActiveSourceHighlight } from "./source-evidence-pane";

export interface InlineFieldDiffBannerProps {
  readonly disabled: boolean;
  readonly onAccept: (proposal: ProposalRecord) => void;
  readonly onEdit: (proposal: ProposalRecord, editedValue: string) => void;
  readonly onReject: (proposalId: string) => void;
  readonly onViewQuote: (highlight: ActiveSourceHighlight) => void;
  readonly proposal: ProposalRecord;
}

export function InlineFieldDiffBanner({
  disabled,
  onAccept,
  onEdit,
  onReject,
  onViewQuote,
  proposal,
}: InlineFieldDiffBannerProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftValue, setDraftValue] = useState(proposal.proposedValue);

  const displayCurrent =
    proposal.field === "status"
      ? formatInvoiceStatus(proposal.currentValue)
      : proposal.currentValue || "(empty)";
  const displayProposed =
    proposal.field === "status"
      ? formatInvoiceStatus(proposal.proposedValue)
      : proposal.proposedValue;

  const handleDraftChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setDraftValue(event.target.value);
    },
    []
  );

  const handleAccept = useCallback(() => {
    onAccept(proposal);
  }, [onAccept, proposal]);

  const handleSaveEdit = useCallback(() => {
    onEdit(proposal, draftValue.trim());
    setIsEditing(false);
  }, [draftValue, onEdit, proposal]);

  const handleCancelEdit = useCallback(() => {
    setDraftValue(proposal.proposedValue);
    setIsEditing(false);
  }, [proposal.proposedValue]);

  const handleStartEdit = useCallback(() => {
    setDraftValue(proposal.proposedValue);
    setIsEditing(true);
  }, [proposal.proposedValue]);

  const handleReject = useCallback(() => {
    onReject(proposal.id);
  }, [onReject, proposal.id]);

  const handleViewQuote = useCallback(() => {
    onViewQuote({
      documentId: proposal.sourceDocumentId,
      field: proposal.field,
      label: `Proposed ${FIELD_LABELS[proposal.field]} update`,
      quote: proposal.sourceQuote,
    });
  }, [onViewQuote, proposal]);

  return (
    <div
      className="border-ai-border bg-ai-surface flex flex-col gap-2 rounded-md border p-2.5 text-[11px]"
      data-testid={`proposal-banner-${proposal.field}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <span className="bg-background/80 text-muted-foreground rounded px-1.5 py-0.5 line-through">
            {displayCurrent}
          </span>
          <ArrowRight className="text-ai-text size-3" />
          <span className="border-ai-border bg-background text-ai-text rounded border px-1.5 py-0.5 font-semibold">
            {displayProposed}
          </span>
        </div>
        <button
          className="text-ai-text inline-flex items-center gap-1 text-[10.5px] font-medium underline underline-offset-2 hover:opacity-80"
          onClick={handleViewQuote}
          type="button"
        >
          <FileSearch className="size-3" />
          View quote
        </button>
      </div>

      <p className="text-foreground/85 leading-snug">{proposal.reason}</p>

      {isEditing ? (
        <div className="flex items-center gap-1.5">
          <Input
            aria-label={`Override value for ${FIELD_LABELS[proposal.field]}`}
            className="bg-background"
            onChange={handleDraftChange}
            value={draftValue}
          />
          <Button
            disabled={disabled || draftValue.trim().length === 0}
            onClick={handleSaveEdit}
            size="sm"
          >
            Save
          </Button>
          <Button onClick={handleCancelEdit} size="sm" variant="ghost">
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            aria-label={`Accept AI proposal for ${proposal.field}`}
            disabled={disabled}
            onClick={handleAccept}
            size="sm"
          >
            <Check />
            Accept
          </Button>
          <Button
            aria-label={`Edit AI proposal for ${proposal.field}`}
            disabled={disabled}
            onClick={handleStartEdit}
            size="sm"
            variant="outline"
          >
            <Edit3 />
            Edit
          </Button>
          <Button
            aria-label={`Reject AI proposal for ${proposal.field}`}
            disabled={disabled}
            onClick={handleReject}
            size="sm"
            variant="ghost"
          >
            <X />
            Reject
          </Button>
        </div>
      )}
    </div>
  );
}
