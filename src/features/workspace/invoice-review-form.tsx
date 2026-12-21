import { useForm } from "@tanstack/react-form";
import type { FormEvent } from "react";
import { useCallback, useEffect, useRef } from "react";
import { Badge } from "#/components/ui/badge";
import { ScrollArea } from "#/components/ui/scroll-area";
import { Separator } from "#/components/ui/separator";
import type {
  ProposalRecord,
  ReviewableFieldKey,
  ReviewRecordState,
} from "#/core/audit/types";
import { DiscrepancyCard } from "./discrepancy-card";
import { FieldControl } from "./field-control";
import { FIELD_LABELS, ORDERED_FIELDS, reviewFormSchema } from "./field-meta";
import { InlineFieldDiffBanner } from "./inline-field-diff-banner";
import { ProvenancePill } from "./provenance-pill";
import type { ActiveSourceHighlight } from "./source-evidence-pane";

export interface InvoiceReviewFormProps {
  readonly activeHighlightQuote: string | null;
  readonly onApproveProposal: (proposalId: string) => void;
  readonly onEditProposal: (proposalId: string, editedValue: string) => void;
  readonly onHighlightSource: (highlight: ActiveSourceHighlight) => void;
  readonly onManualEditField: (
    field: ReviewableFieldKey,
    value: string
  ) => void;
  readonly onRejectProposal: (proposalId: string) => void;
  readonly onResolveDiscrepancy: (
    discrepancyId: string,
    resolution: "resolved" | "dismissed"
  ) => void;
  readonly review: ReviewRecordState;
}

function extractFieldError(errors: readonly unknown[]): string | null {
  const [rawError] = errors;
  if (typeof rawError === "string") {
    return rawError;
  }
  if (rawError && typeof rawError === "object" && "message" in rawError) {
    return String((rawError as { readonly message: unknown }).message);
  }
  return null;
}

export function InvoiceReviewForm({
  activeHighlightQuote,
  onApproveProposal,
  onEditProposal,
  onHighlightSource,
  onManualEditField,
  onRejectProposal,
  onResolveDiscrepancy,
  review,
}: InvoiceReviewFormProps) {
  const isFinalized = Boolean(review.finalizedAt);

  const form = useForm({
    defaultValues: {
      amount: review.fields.amount,
      category: review.fields.category,
      date: review.fields.date,
      status: review.fields.status,
      tax_id: review.fields.tax_id,
      vendor: review.fields.vendor,
    },
    validators: {
      onChange: reviewFormSchema,
    },
  });

  const previousFieldsRef = useRef(review.fields);

  useEffect(() => {
    if (previousFieldsRef.current === review.fields) {
      return;
    }
    previousFieldsRef.current = review.fields;
    form.reset({
      amount: review.fields.amount,
      category: review.fields.category,
      date: review.fields.date,
      status: review.fields.status,
      tax_id: review.fields.tax_id,
      vendor: review.fields.vendor,
    });
  }, [form, review.fields]);

  const handleAcceptProposal = useCallback(
    (proposal: ProposalRecord) => {
      onApproveProposal(proposal.id);
      form.setFieldValue(proposal.field, proposal.proposedValue);
    },
    [form, onApproveProposal]
  );

  const handleEditProposal = useCallback(
    (proposal: ProposalRecord, editedValue: string) => {
      onEditProposal(proposal.id, editedValue);
      form.setFieldValue(proposal.field, editedValue);
    },
    [form, onEditProposal]
  );

  const handleManualEdit = useCallback(
    (fieldKey: ReviewableFieldKey, value: string) => {
      if (!reviewFormSchema.shape[fieldKey].safeParse(value).success) {
        return;
      }
      onManualEditField(fieldKey, value);
    },
    [onManualEditField]
  );

  const handleFormSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      form.handleSubmit().catch(() => undefined);
    },
    [form]
  );

  const openHighCount = review.discrepancies.filter(
    (item) => item.severity === "high" && item.status === "open"
  ).length;

  return (
    <section
      aria-label="Structured invoice review form"
      className="border-border bg-card flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border"
    >
      <div className="border-border bg-muted/30 flex items-center justify-between gap-2 border-b px-3.5 py-2">
        <h2 className="text-xs font-semibold tracking-tight">
          Structured Review Form
        </h2>
        <span className="text-muted-foreground text-[10.5px]">
          {isFinalized
            ? "Read-only (finalized)"
            : "AI edits require explicit approval"}
        </span>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex min-w-0 flex-col gap-5 p-4">
          <form className="flex flex-col gap-3.5" onSubmit={handleFormSubmit}>
            {ORDERED_FIELDS.map((fieldKey) => {
              const pendingProposals = review.proposals.filter(
                (proposal) =>
                  proposal.field === fieldKey && proposal.status === "pending"
              );
              const provenance = review.fieldProvenance[fieldKey];
              const label = FIELD_LABELS[fieldKey];

              return (
                <form.Field key={fieldKey} name={fieldKey}>
                  {(field) => {
                    const { errors } = field.state.meta;
                    const firstError = extractFieldError(errors);
                    const inputId = `field-${fieldKey}`;

                    return (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            className="text-foreground text-xs font-medium"
                            htmlFor={inputId}
                          >
                            {label}
                          </label>
                          <ProvenancePill provenance={provenance} />
                        </div>

                        <FieldControl
                          disabled={isFinalized}
                          fieldKey={fieldKey}
                          inputId={inputId}
                          onBlur={field.handleBlur}
                          onChange={field.handleChange}
                          onManualEdit={handleManualEdit}
                          value={field.state.value}
                        />

                        {firstError ? (
                          <p
                            className="text-severity-high-text text-[11px]"
                            role="alert"
                          >
                            {firstError}
                          </p>
                        ) : null}

                        {pendingProposals.map((proposal) => (
                          <InlineFieldDiffBanner
                            disabled={isFinalized}
                            key={proposal.id}
                            onAccept={handleAcceptProposal}
                            onEdit={handleEditProposal}
                            onReject={onRejectProposal}
                            onViewQuote={onHighlightSource}
                            proposal={proposal}
                          />
                        ))}
                      </div>
                    );
                  }}
                </form.Field>
              );
            })}
          </form>

          <Separator />

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-tight">
                Flagged Discrepancies ({review.discrepancies.length})
              </h3>
              {openHighCount > 0 ? (
                <Badge variant="highSeverity">{openHighCount} high open</Badge>
              ) : null}
            </div>

            {review.discrepancies.length === 0 ? (
              <p className="border-border text-muted-foreground rounded-md border border-dashed p-3 text-center text-[11px]">
                No discrepancies flagged yet. Run the policy check to inspect
                documents against compliance clauses.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {review.discrepancies.map((discrepancy) => (
                  <DiscrepancyCard
                    disabled={isFinalized}
                    discrepancy={discrepancy}
                    isHighlighted={
                      activeHighlightQuote === discrepancy.sourceQuote
                    }
                    key={discrepancy.id}
                    onResolve={onResolveDiscrepancy}
                    onSelectQuote={onHighlightSource}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>
    </section>
  );
}
