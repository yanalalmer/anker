import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "#/components/ui/tooltip";
import type { PublicAiRuntimeInfo } from "#/core/ai/config";
import type { AgentAction } from "#/core/ai/types";
import { computeFinalizationGuardrail } from "#/core/audit/guardrail";
import type { ReviewAction } from "#/core/audit/reducer";
import type { ReviewableFieldKey } from "#/core/audit/types";
import type { AgentRunStatus } from "#/domain/invoices/queries";
import type { InvoiceRecord, InvoiceRiskLevel } from "#/domain/invoices/schema";
import { formatInvoiceStatus } from "#/domain/invoices/schema";
import { nowIso } from "#/lib/time";
import type { WorkspacePanelTab } from "./agent-panel";
import { AgentPanel } from "./agent-panel";
import { InvoiceReviewForm } from "./invoice-review-form";
import type { ActiveSourceHighlight } from "./source-evidence-pane";
import { SourceEvidencePane } from "./source-evidence-pane";

export interface AgenticWorkspaceProps {
  readonly activeTab: WorkspacePanelTab;
  readonly initialDocumentId?: string;
  readonly invoice: InvoiceRecord;
  readonly onBackToQueue: () => void;
  readonly onDispatchAction: (action: ReviewAction) => void;
  readonly onRunAgent: (action: AgentAction, instruction?: string) => void;
  readonly onTabChange: (tab: WorkspacePanelTab) => void;
  readonly runStatus: AgentRunStatus;
  readonly runtime: PublicAiRuntimeInfo | null;
}

function getRiskBadgeVariant(
  risk: InvoiceRiskLevel
): "highSeverity" | "aiProposed" | "secondary" {
  if (risk === "high") {
    return "highSeverity";
  }
  if (risk === "medium") {
    return "aiProposed";
  }
  return "secondary";
}

function getApproveButtonLabel(
  canFinalize: boolean,
  blockingCount: number
): string {
  if (canFinalize) {
    return "Approve Invoice";
  }
  return `Approve Invoice (${blockingCount} unresolved)`;
}

function getWorkspaceStatusBadgeVariant(
  isFinalized: boolean,
  isRejected: boolean
): "highSeverity" | "humanVerified" | "outline" {
  if (!isFinalized) {
    return "outline";
  }
  return isRejected ? "highSeverity" : "humanVerified";
}

export function AgenticWorkspace({
  activeTab,
  initialDocumentId,
  invoice,
  onBackToQueue,
  onDispatchAction,
  onRunAgent,
  onTabChange,
  runStatus,
  runtime,
}: AgenticWorkspaceProps) {
  const [firstDocument] = invoice.documents;
  const defaultDocId =
    initialDocumentId &&
    invoice.documents.some((doc) => doc.id === initialDocumentId)
      ? initialDocumentId
      : (firstDocument?.id ?? "");

  const [activeDocumentId, setActiveDocumentId] =
    useState<string>(defaultDocId);
  const [activeHighlight, setActiveHighlight] =
    useState<ActiveSourceHighlight | null>(null);

  useEffect(() => {
    setActiveDocumentId(defaultDocId);
    setActiveHighlight(null);
  }, [defaultDocId]);

  const guardrail = computeFinalizationGuardrail(invoice.review);
  const isFinalized = Boolean(invoice.review.finalizedAt);
  const isRejected = invoice.review.fields.status === "rejected";

  const handleHighlightSource = useCallback(
    (highlight: ActiveSourceHighlight) => {
      setActiveDocumentId(highlight.documentId);
      setActiveHighlight(highlight);
    },
    []
  );

  const handleClearHighlight = useCallback(() => {
    setActiveHighlight(null);
  }, []);

  const handleApproveInvoice = useCallback(() => {
    onDispatchAction({
      outcome: "approved",
      timestamp: nowIso(),
      type: "FINALIZE_INVOICE",
    });
  }, [onDispatchAction]);

  const handleRejectInvoice = useCallback(() => {
    onDispatchAction({
      outcome: "rejected",
      timestamp: nowIso(),
      type: "FINALIZE_INVOICE",
    });
  }, [onDispatchAction]);

  const handleApproveProposal = useCallback(
    (proposalId: string) => {
      onDispatchAction({
        proposalId,
        timestamp: nowIso(),
        type: "APPROVE_PROPOSAL",
      });
    },
    [onDispatchAction]
  );

  const handleEditProposal = useCallback(
    (proposalId: string, editedValue: string) => {
      onDispatchAction({
        editedValue,
        proposalId,
        timestamp: nowIso(),
        type: "EDIT_PROPOSAL",
      });
    },
    [onDispatchAction]
  );

  const handleRejectProposal = useCallback(
    (proposalId: string) => {
      onDispatchAction({
        proposalId,
        timestamp: nowIso(),
        type: "REJECT_PROPOSAL",
      });
    },
    [onDispatchAction]
  );

  const handleManualEditField = useCallback(
    (field: ReviewableFieldKey, value: string) => {
      onDispatchAction({
        field,
        timestamp: nowIso(),
        type: "MANUAL_EDIT_FIELD",
        value,
      });
    },
    [onDispatchAction]
  );

  const handleResolveDiscrepancy = useCallback(
    (discrepancyId: string, resolution: "resolved" | "dismissed") => {
      onDispatchAction({
        discrepancyId,
        resolution,
        timestamp: nowIso(),
        type: "RESOLVE_DISCREPANCY",
      });
    },
    [onDispatchAction]
  );

  const handleApproveDraft = useCallback(() => {
    onDispatchAction({ timestamp: nowIso(), type: "APPROVE_DRAFT" });
  }, [onDispatchAction]);

  const handleRejectDraft = useCallback(() => {
    onDispatchAction({ timestamp: nowIso(), type: "REJECT_DRAFT" });
  }, [onDispatchAction]);

  const handleUpdateDraft = useCallback(
    (draft: {
      readonly body: string;
      readonly recipient: string;
      readonly subject: string;
    }) => {
      onDispatchAction({ ...draft, timestamp: nowIso(), type: "UPDATE_DRAFT" });
    },
    [onDispatchAction]
  );

  const handleSelectTraceDocument = useCallback((docId: string) => {
    if (docId) {
      setActiveDocumentId(docId);
    }
  }, []);

  const approveButtonLabel = getApproveButtonLabel(
    guardrail.canFinalize,
    guardrail.blockingCount
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Button onClick={onBackToQueue} size="sm" variant="ghost">
            <ArrowLeft />
            Queue
          </Button>
          <span className="bg-border h-4 w-px" />
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-sm font-semibold tracking-tight">
                {invoice.title}
              </h1>
              <span className="text-muted-foreground font-mono text-[11px]">
                {invoice.id}
              </span>
              <Badge
                className="capitalize"
                variant={getRiskBadgeVariant(invoice.riskLevel)}
              >
                {invoice.riskLevel} risk
              </Badge>
              <Badge
                variant={getWorkspaceStatusBadgeVariant(
                  isFinalized,
                  isRejected
                )}
              >
                {formatInvoiceStatus(invoice.review.fields.status)}
              </Badge>
            </div>
            <p className="text-muted-foreground truncate text-[11px]">
              Submitted by {invoice.submitterName} (
              {invoice.submitterDepartment}) &middot; {invoice.summary}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isFinalized ? (
            <Badge
              className="px-2.5 py-1 text-xs"
              variant={isRejected ? "highSeverity" : "humanVerified"}
            >
              {isRejected ? <XCircle /> : <CheckCircle2 />}
              {isRejected ? "Rejected" : "Approved"} by{" "}
              {invoice.review.finalizedBy}
            </Badge>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex flex-wrap items-center gap-2">
                  <Button
                    disabled={!guardrail.canFinalize}
                    onClick={handleRejectInvoice}
                    size="sm"
                    variant="outline"
                  >
                    {guardrail.canFinalize ? <XCircle /> : <Lock />}
                    Reject Invoice
                  </Button>
                  <Button
                    disabled={!guardrail.canFinalize}
                    onClick={handleApproveInvoice}
                    size="sm"
                  >
                    {guardrail.canFinalize ? <CheckCircle2 /> : <Lock />}
                    {approveButtonLabel}
                  </Button>
                </span>
              </TooltipTrigger>
              {guardrail.blockingReasons.length > 0 ? (
                <TooltipContent>
                  <div className="flex flex-col gap-1">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <ShieldAlert className="size-3" />
                      Finalization guarded
                    </span>
                    {guardrail.blockingReasons.map((reason) => (
                      <span key={reason}>&bull; {reason}</span>
                    ))}
                  </div>
                </TooltipContent>
              ) : null}
            </Tooltip>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:h-[calc(100vh-158px)] lg:grid-cols-[minmax(300px,1fr)_minmax(360px,1.15fr)_minmax(320px,0.95fr)]">
        <SourceEvidencePane
          activeDocumentId={activeDocumentId}
          activeHighlight={activeHighlight}
          documents={invoice.documents}
          onClearHighlight={handleClearHighlight}
          onSelectDocument={setActiveDocumentId}
        />

        <InvoiceReviewForm
          activeHighlightQuote={activeHighlight?.quote ?? null}
          key={invoice.id}
          onApproveProposal={handleApproveProposal}
          onEditProposal={handleEditProposal}
          onHighlightSource={handleHighlightSource}
          onManualEditField={handleManualEditField}
          onRejectProposal={handleRejectProposal}
          onResolveDiscrepancy={handleResolveDiscrepancy}
          review={invoice.review}
        />

        <AgentPanel
          activeTab={activeTab}
          onApproveDraft={handleApproveDraft}
          onRejectDraft={handleRejectDraft}
          onRunAgent={onRunAgent}
          onSelectTraceDocument={handleSelectTraceDocument}
          onTabChange={onTabChange}
          onUpdateDraft={handleUpdateDraft}
          review={invoice.review}
          runStatus={runStatus}
          runtime={runtime}
        />
      </div>
    </div>
  );
}
