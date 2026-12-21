import { useNavigate } from "@tanstack/react-router";
import type { SortingState } from "@tanstack/react-table";
import { useTable } from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useMemo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";
import type { InvoiceRecord } from "#/domain/invoices/schema";
import { queueColumns, queueTableFeatures } from "./queue-columns";
import type { QueueFilterParams, QueueSortField } from "./queue-toolbar";
import { QueueToolbar } from "./queue-toolbar";

export type { QueueFilterParams, QueueSortField } from "./queue-toolbar";

export interface InvoiceQueueTableProps {
  readonly filters: QueueFilterParams;
  readonly invoices: readonly InvoiceRecord[];
  readonly onFiltersChange: (next: QueueFilterParams) => void;
}

const ALLOWED_SORT_IDS = new Set<string>(["id", "amount", "risk", "date"]);

function InvoiceTableRow({
  children,
  invoiceId,
  onOpen,
}: {
  readonly children: ReactNode;
  readonly invoiceId: string;
  readonly onOpen: (id: string) => void;
}) {
  const handleClick = useCallback(() => {
    onOpen(invoiceId);
  }, [invoiceId, onOpen]);

  return (
    <TableRow className="cursor-pointer" onClick={handleClick}>
      {children}
    </TableRow>
  );
}

export function InvoiceQueueTable({
  invoices,
  filters,
  onFiltersChange,
}: InvoiceQueueTableProps) {
  const navigate = useNavigate();

  const filteredData = useMemo(() => {
    const query = (filters.q ?? "").trim().toLowerCase();
    return invoices.filter((invoice) => {
      if (filters.status && invoice.review.fields.status !== filters.status) {
        return false;
      }
      if (filters.risk && invoice.riskLevel !== filters.risk) {
        return false;
      }
      if (query.length > 0) {
        const haystack = [
          invoice.id,
          invoice.review.fields.vendor,
          invoice.submitterName,
          invoice.review.fields.category,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [invoices, filters.q, filters.risk, filters.status]);

  const sorting: SortingState = useMemo(() => {
    if (!filters.sortBy) {
      return [];
    }
    return [{ desc: filters.sortDir === "desc", id: filters.sortBy }];
  }, [filters.sortBy, filters.sortDir]);

  const handleOpenInvoice = useCallback(
    (invoiceId: string) => {
      navigate({
        params: { invoiceId },
        to: "/invoices/$invoiceId",
      }).catch(() => undefined);
    },
    [navigate]
  );

  const table = useTable({
    columns: queueColumns,
    data: filteredData,
    features: queueTableFeatures,
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      const [first] = next;
      if (!first) {
        onFiltersChange({ ...filters, sortBy: undefined, sortDir: undefined });
        return;
      }
      if (ALLOWED_SORT_IDS.has(first.id)) {
        onFiltersChange({
          ...filters,
          sortBy: first.id as QueueSortField,
          sortDir: first.desc ? "desc" : "asc",
        });
      }
    },
    state: { sorting },
  });

  return (
    <div className="flex flex-col gap-3">
      <QueueToolbar filters={filters} onFiltersChange={onFiltersChange} />

      <div className="border-border bg-card overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="bg-muted/40">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow className="hover:bg-transparent" key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  if (header.isPlaceholder) {
                    return <TableHead key={header.id} />;
                  }
                  const canSort = header.column.getCanSort();
                  return (
                    <TableHead key={header.id}>
                      {canSort ? (
                        <button
                          className="hover:text-foreground inline-flex items-center gap-1 text-[11px] font-medium tracking-wide uppercase"
                          onClick={header.column.getToggleSortingHandler()}
                          type="button"
                        >
                          <table.FlexRender header={header} />
                          <ArrowUpDown className="size-3 opacity-60" />
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  className="text-muted-foreground h-24 text-center text-xs"
                  colSpan={queueColumns.length}
                >
                  No invoices match the active filters.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <InvoiceTableRow
                  invoiceId={row.original.id}
                  key={row.id}
                  onOpen={handleOpenInvoice}
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </InvoiceTableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
