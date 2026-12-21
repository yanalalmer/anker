import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFns,
  globalFilteringFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
} from "@tanstack/react-table";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { Badge } from "#/components/ui/badge";
import { computeFinalizationGuardrail } from "#/core/audit/guardrail";
import type { InvoiceRecord, InvoiceRiskLevel } from "#/domain/invoices/schema";
import {
  formatEuroAmount,
  formatInvoiceStatus,
} from "#/domain/invoices/schema";

export const queueTableFeatures = tableFeatures({
  columnFilteringFeature,
  filterFns,
  filteredRowModel: createFilteredRowModel(),
  globalFilteringFeature,
  rowSortingFeature,
  sortFns,
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<
  typeof queueTableFeatures,
  InvoiceRecord
>();

const RISK_RANK: Readonly<Record<InvoiceRiskLevel, number>> = {
  high: 3,
  low: 1,
  medium: 2,
};

function statusBadgeVariant(
  status: string
): "humanVerified" | "aiProposed" | "highSeverity" | "secondary" {
  if (status === "approved" || status === "ready_for_approval") {
    return "humanVerified";
  }
  if (status === "needs_clarification") {
    return "aiProposed";
  }
  if (status === "rejected") {
    return "highSeverity";
  }
  return "secondary";
}

function riskBadgeVariant(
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

function stopLinkPropagation(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

function TriageCell({ invoice }: { readonly invoice: InvoiceRecord }) {
  const guardrail = computeFinalizationGuardrail(invoice.review);
  if (invoice.review.finalizedAt) {
    return (
      <Badge variant="humanVerified">
        <CheckCircle2 />
        Finalized
      </Badge>
    );
  }
  if (invoice.review.lastRunModel === null) {
    return (
      <span className="text-muted-foreground text-[11px]">Not analyzed</span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {guardrail.unresolvedHighSeverityCount > 0 ? (
        <Badge variant="highSeverity">
          <AlertTriangle />
          {guardrail.unresolvedHighSeverityCount} high
        </Badge>
      ) : null}
      {guardrail.pendingProposalCount > 0 ? (
        <Badge variant="aiProposed">
          <Sparkles />
          {guardrail.pendingProposalCount} proposed
        </Badge>
      ) : null}
      {guardrail.blockingCount === 0 ? (
        <Badge variant="humanVerified">
          <CheckCircle2 />
          Clear
        </Badge>
      ) : null}
    </div>
  );
}

export const queueColumns = [
  columnHelper.accessor("id", {
    cell: ({ row }) => (
      <div className="flex flex-col gap-0.5">
        <Link
          aria-label={`Open invoice ${row.original.id}`}
          className="text-foreground font-mono text-xs font-medium hover:underline"
          onClick={stopLinkPropagation}
          params={{ invoiceId: row.original.id }}
          to="/invoices/$invoiceId"
        >
          {row.original.id}
        </Link>
        <span className="text-muted-foreground text-[11px]">
          {row.original.submitterName}
        </span>
      </div>
    ),
    header: "Invoice",
    id: "id",
  }),
  columnHelper.accessor((row) => row.review.fields.vendor, {
    cell: ({ row }) => (
      <div className="flex flex-col gap-0.5">
        <span className="text-foreground text-xs font-medium">
          {row.original.review.fields.vendor}
        </span>
        <span className="text-muted-foreground text-[11px]">
          {row.original.review.fields.category}
        </span>
      </div>
    ),
    enableSorting: false,
    header: "Vendor & Category",
    id: "vendor",
  }),
  columnHelper.accessor(
    (row) => Number.parseFloat(row.review.fields.amount) || 0,
    {
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium tabular-nums">
          {formatEuroAmount(row.original.review.fields.amount)}
        </span>
      ),
      header: "Amount",
      id: "amount",
    }
  ),
  columnHelper.accessor((row) => RISK_RANK[row.riskLevel], {
    cell: ({ row }) => (
      <Badge
        className="capitalize"
        variant={riskBadgeVariant(row.original.riskLevel)}
      >
        {row.original.riskLevel}
      </Badge>
    ),
    header: "Risk",
    id: "risk",
  }),
  columnHelper.display({
    cell: ({ row }) => <TriageCell invoice={row.original} />,
    enableSorting: false,
    header: "AI Triage",
    id: "triage",
  }),
  columnHelper.accessor((row) => row.review.fields.status, {
    cell: ({ row }) => (
      <Badge variant={statusBadgeVariant(row.original.review.fields.status)}>
        {formatInvoiceStatus(row.original.review.fields.status)}
      </Badge>
    ),
    enableSorting: false,
    header: "Status",
    id: "status",
  }),
  columnHelper.accessor((row) => row.review.fields.date, {
    cell: ({ row }) => (
      <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
        {row.original.review.fields.date}
      </span>
    ),
    header: "Invoice Date",
    id: "date",
  }),
  columnHelper.display({
    cell: () => (
      <ChevronRight className="text-muted-foreground ml-auto size-4" />
    ),
    enableSorting: false,
    header: "",
    id: "open",
  }),
] as ColumnDef<typeof queueTableFeatures, InvoiceRecord>[];
