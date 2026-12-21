import { Link } from "@tanstack/react-router";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { useCallback } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "#/components/ui/tooltip";
import { useResetInvoicesMutation } from "#/domain/invoices/queries";

export interface HeaderRuntimeInfo {
  readonly baseUrlHost: string;
  readonly configured: boolean;
  readonly model: string;
}

export interface AppHeaderProps {
  readonly runtime?: HeaderRuntimeInfo | null;
}

export function AppHeader({ runtime = null }: AppHeaderProps) {
  const resetMutation = useResetInvoicesMutation();

  const handleReset = useCallback(() => {
    resetMutation.mutate();
  }, [resetMutation]);

  const isLoadingRuntime = runtime === null;
  const isConfigured = Boolean(runtime?.configured);
  let runtimeBadgeVariant: "humanVerified" | "aiProposed" | "secondary" =
    "aiProposed";
  let runtimeBadgeLabel = "API Key Missing";
  let runtimeTooltipText =
    "Set OPENROUTER_API_KEY in .env.local and restart the dev server to run live compliance analysis.";

  if (isLoadingRuntime) {
    runtimeBadgeVariant = "secondary";
    runtimeBadgeLabel = "Checking API...";
    runtimeTooltipText = "Checking server AI runtime configuration...";
  } else if (isConfigured && runtime) {
    runtimeBadgeVariant = "humanVerified";
    runtimeBadgeLabel = "Live API";
    runtimeTooltipText = `Connected to ${runtime.baseUrlHost} using ${runtime.model}`;
  }

  return (
    <header className="border-border bg-background/95 sticky top-0 z-30 border-b backdrop-blur">
      <div className="mx-auto flex h-13 max-w-[1600px] items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-3">
          <Link
            className="text-foreground flex items-center gap-2 text-sm font-semibold tracking-tight"
            search={{}}
            to="/"
          >
            <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
              <ShieldCheck className="size-4" />
            </span>
            <span>Fidacta AI</span>
            <span className="text-muted-foreground hidden font-normal sm:inline">
              Invoice Compliance Workbench
            </span>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="border-border bg-muted/40 hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] md:flex">
            <span className="text-muted-foreground">Model</span>
            <span
              className="text-foreground max-w-[220px] truncate font-mono font-medium"
              data-testid="header-model-badge"
            >
              {runtime?.model ?? "Loading..."}
            </span>
          </div>

          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <Badge variant={runtimeBadgeVariant}>{runtimeBadgeLabel}</Badge>
              </span>
            </TooltipTrigger>
            <TooltipContent>{runtimeTooltipText}</TooltipContent>
          </Tooltip>

          <Button
            disabled={resetMutation.isPending}
            onClick={handleReset}
            size="sm"
            variant="outline"
          >
            <RotateCcw />
            Reset Invoices
          </Button>
        </div>
      </div>
    </header>
  );
}
