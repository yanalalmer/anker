import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback } from "react";
import { z } from "zod";
import { Button } from "#/components/ui/button";
import type { AgentAction } from "#/core/ai/types";
import type { ReviewAction } from "#/core/audit/reducer";
import {
  useAiRuntimeQuery,
  useDispatchInvoiceActionMutation,
  useInvoiceQuery,
  useRunAgentAnalysis,
} from "#/domain/invoices/queries";
import type { WorkspacePanelTab } from "#/features/workspace/agent-panel";
import { AgenticWorkspace } from "#/features/workspace/agentic-workspace";

export interface WorkspaceSearchParams {
  readonly doc?: string;
  readonly tab?: WorkspacePanelTab;
}

const rawWorkspaceSearchSchema = z.object({
  doc: z.string().optional().catch(undefined),
  tab: z.enum(["trace", "draft", "audit"]).optional().catch(undefined),
});

function parseWorkspaceSearch(search: unknown): WorkspaceSearchParams {
  const parsed = rawWorkspaceSearchSchema.parse(
    typeof search === "object" && search !== null ? search : {}
  );
  return {
    ...(parsed.doc ? { doc: parsed.doc } : {}),
    ...(parsed.tab ? { tab: parsed.tab } : {}),
  };
}

function InvoiceWorkspaceRoute() {
  const { invoiceId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/invoices/$invoiceId" });
  const { data: runtime = null } = useAiRuntimeQuery();

  const { data: invoice, isLoading } = useInvoiceQuery(invoiceId);
  const dispatchMutation = useDispatchInvoiceActionMutation(invoiceId);
  const { run, status: runStatus } = useRunAgentAnalysis(invoiceId);

  const activeTab: WorkspacePanelTab = search.tab ?? "trace";

  const handleTabChange = useCallback(
    (tab: WorkspacePanelTab) => {
      navigate({
        replace: true,
        search: (previous) => ({ ...previous, tab }),
      }).catch(() => undefined);
    },
    [navigate]
  );

  const handleBackToQueue = useCallback(() => {
    navigate({ search: {}, to: "/" }).catch(() => undefined);
  }, [navigate]);

  const handleDispatchAction = useCallback(
    (action: ReviewAction) => {
      dispatchMutation.mutate(action);
    },
    [dispatchMutation]
  );

  const handleRunAgent = useCallback(
    (action: AgentAction, instruction?: string) => {
      run({
        action,
        instruction,
        onDraftGenerated: () => handleTabChange("draft"),
      }).catch(() => undefined);
    },
    [handleTabChange, run]
  );

  if (isLoading) {
    return (
      <div className="border-border bg-card text-muted-foreground rounded-lg border p-8 text-center text-xs">
        Loading invoice {invoiceId}...
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="border-border bg-card flex flex-col items-center gap-3 rounded-lg border p-10 text-center">
        <h1 className="text-sm font-semibold">Invoice not found</h1>
        <p className="text-muted-foreground text-xs">
          No invoice with ID <span className="font-mono">{invoiceId}</span>{" "}
          exists in the local review queue.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link search={{}} to="/">
            <ArrowLeft />
            Back to Queue
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <AgenticWorkspace
      activeTab={activeTab}
      initialDocumentId={search.doc}
      invoice={invoice}
      onBackToQueue={handleBackToQueue}
      onDispatchAction={handleDispatchAction}
      onRunAgent={handleRunAgent}
      onTabChange={handleTabChange}
      runStatus={runStatus}
      runtime={runtime}
    />
  );
}

export const Route = createFileRoute("/invoices/$invoiceId")({
  component: InvoiceWorkspaceRoute,
  validateSearch: (search) => parseWorkspaceSearch(search),
});
