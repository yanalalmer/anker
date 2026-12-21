import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, FileStack, Sparkles } from "lucide-react";
import { useCallback, useMemo } from "react";
import { Card, CardContent } from "#/components/ui/card";
import { useInvoicesQuery } from "#/domain/invoices/queries";
import type { QueueFilterParams } from "#/features/queue/invoice-queue-table";
import { InvoiceQueueTable } from "#/features/queue/invoice-queue-table";
import {
  computeQueueMetrics,
  parseQueueSearch,
} from "#/features/queue/queue-metrics";

function InvoiceQueuePage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const { data: invoices = [] } = useInvoicesQuery();

  const metrics = useMemo(() => computeQueueMetrics(invoices), [invoices]);

  const handleFiltersChange = useCallback(
    (next: QueueFilterParams) => {
      navigate({
        replace: true,
        search: () => parseQueueSearch(next),
      }).catch(() => undefined);
    },
    [navigate]
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold tracking-tight">
          Invoice Compliance Queue
        </h1>
        <p className="text-muted-foreground text-xs">
          Inspect submitted vendor and expense invoices with AI-assisted policy
          checks, source-grounded discrepancies, and explicit human sign-off.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-muted-foreground text-[11px]">
                Total Invoices
              </span>
              <span className="text-xl font-semibold tabular-nums">
                {metrics.total}
              </span>
            </div>
            <FileStack className="text-muted-foreground size-4" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-muted-foreground text-[11px]">
                Open High-Severity Flags
              </span>
              <span className="text-severity-high-text text-xl font-semibold tabular-nums">
                {metrics.highFlags}
              </span>
            </div>
            <AlertTriangle className="text-severity-high-text size-4" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-muted-foreground text-[11px]">
                Pending AI Proposals
              </span>
              <span className="text-ai-text text-xl font-semibold tabular-nums">
                {metrics.pendingProposals}
              </span>
            </div>
            <Sparkles className="text-ai-text size-4" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-muted-foreground text-[11px]">
                Finalized
              </span>
              <span className="text-verified-text text-xl font-semibold tabular-nums">
                {metrics.finalized}
              </span>
            </div>
            <CheckCircle2 className="text-verified-text size-4" />
          </CardContent>
        </Card>
      </div>

      <InvoiceQueueTable
        filters={search}
        invoices={invoices}
        onFiltersChange={handleFiltersChange}
      />
    </div>
  );
}

export const Route = createFileRoute("/")({
  component: InvoiceQueuePage,
  validateSearch: (search) => parseQueueSearch(search),
});
