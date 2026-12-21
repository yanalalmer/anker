import { Search } from "lucide-react";
import type { ChangeEvent } from "react";
import { useCallback } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import type { InvoiceRiskLevel } from "#/domain/invoices/schema";

export type QueueSortField = "id" | "amount" | "risk" | "date";

export interface QueueFilterParams {
  readonly q?: string;
  readonly risk?: InvoiceRiskLevel;
  readonly sortBy?: QueueSortField;
  readonly sortDir?: "asc" | "desc";
  readonly status?: string;
}

export interface QueueToolbarProps {
  readonly filters: QueueFilterParams;
  readonly onFiltersChange: (next: QueueFilterParams) => void;
}

const RISK_OPTIONS: readonly {
  readonly label: string;
  readonly value: InvoiceRiskLevel | undefined;
}[] = [
  { label: "All risk", value: undefined },
  { label: "High", value: "high" },
  { label: "Medium", value: "medium" },
  { label: "Low", value: "low" },
];

const STATUS_OPTIONS: readonly {
  readonly label: string;
  readonly value: string | undefined;
}[] = [
  { label: "All status", value: undefined },
  { label: "Pending", value: "pending_review" },
  { label: "Clarification", value: "needs_clarification" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
];

function FilterPillButton<TValue extends string | undefined>({
  isActive,
  label,
  onSelect,
  value,
}: {
  readonly isActive: boolean;
  readonly label: string;
  readonly onSelect: (value: TValue) => void;
  readonly value: TValue;
}) {
  const handleClick = useCallback(() => {
    onSelect(value);
  }, [onSelect, value]);

  return (
    <button
      aria-pressed={isActive}
      className={
        isActive
          ? "bg-background text-foreground rounded-sm px-2 py-1 text-[11px] font-medium shadow-xs"
          : "text-muted-foreground hover:text-foreground rounded-sm px-2 py-1 text-[11px] transition-colors"
      }
      onClick={handleClick}
      type="button"
    >
      {label}
    </button>
  );
}

export function QueueToolbar({ filters, onFiltersChange }: QueueToolbarProps) {
  const handleSearchChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onFiltersChange({
        ...filters,
        q: event.target.value || undefined,
      });
    },
    [filters, onFiltersChange]
  );

  const handleRiskSelect = useCallback(
    (risk: InvoiceRiskLevel | undefined) => {
      onFiltersChange({ ...filters, risk });
    },
    [filters, onFiltersChange]
  );

  const handleStatusSelect = useCallback(
    (status: string | undefined) => {
      onFiltersChange({ ...filters, status });
    },
    [filters, onFiltersChange]
  );

  const handleClearFilters = useCallback(() => {
    onFiltersChange({
      sortBy: filters.sortBy,
      sortDir: filters.sortDir,
    });
  }, [filters.sortBy, filters.sortDir, onFiltersChange]);

  const activeFilterCount =
    (filters.status ? 1 : 0) +
    (filters.risk ? 1 : 0) +
    ((filters.q?.trim().length ?? 0) > 0 ? 1 : 0);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            aria-label="Search invoices"
            className="pl-8"
            onChange={handleSearchChange}
            placeholder="Search ID, vendor, submitter..."
            value={filters.q ?? ""}
          />
        </div>

        <fieldset
          aria-label="Filter by risk level"
          className="border-border bg-muted/60 flex items-center gap-1 rounded-md border p-0.5"
        >
          {RISK_OPTIONS.map((option) => (
            <FilterPillButton
              isActive={filters.risk === option.value}
              key={option.label}
              label={option.label}
              onSelect={handleRiskSelect}
              value={option.value}
            />
          ))}
        </fieldset>

        <fieldset
          aria-label="Filter by workflow status"
          className="border-border bg-muted/60 flex items-center gap-1 rounded-md border p-0.5"
        >
          {STATUS_OPTIONS.map((option) => (
            <FilterPillButton
              isActive={filters.status === option.value}
              key={option.label}
              label={option.label}
              onSelect={handleStatusSelect}
              value={option.value}
            />
          ))}
        </fieldset>
      </div>

      {activeFilterCount > 0 ? (
        <Button onClick={handleClearFilters} size="sm" variant="ghost">
          Clear filters ({activeFilterCount})
        </Button>
      ) : null}
    </div>
  );
}
