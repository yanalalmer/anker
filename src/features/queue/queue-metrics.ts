import { z } from "zod";
import { computeFinalizationGuardrail } from "#/core/audit/guardrail";
import type { InvoiceRecord } from "#/domain/invoices/schema";
import { invoiceRiskLevelSchema } from "#/domain/invoices/schema";
import type { QueueFilterParams } from "./queue-toolbar";

const rawQueueSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  risk: invoiceRiskLevelSchema.optional().catch(undefined),
  sortBy: z.enum(["id", "amount", "risk", "date"]).optional().catch(undefined),
  sortDir: z.enum(["asc", "desc"]).optional().catch(undefined),
  status: z.string().optional().catch(undefined),
});

export function parseQueueSearch(search: unknown): QueueFilterParams {
  const parsed = rawQueueSearchSchema.parse(
    typeof search === "object" && search !== null ? search : {}
  );

  return {
    ...(parsed.q ? { q: parsed.q } : {}),
    ...(parsed.risk ? { risk: parsed.risk } : {}),
    ...(parsed.sortBy ? { sortBy: parsed.sortBy } : {}),
    ...(parsed.sortDir ? { sortDir: parsed.sortDir } : {}),
    ...(parsed.status ? { status: parsed.status } : {}),
  };
}

export interface QueueMetrics {
  readonly finalized: number;
  readonly highFlags: number;
  readonly pendingProposals: number;
  readonly total: number;
}

export function computeQueueMetrics(
  invoices: readonly InvoiceRecord[]
): QueueMetrics {
  return invoices.reduce<QueueMetrics>(
    (acc, invoice) => {
      const guardrail = computeFinalizationGuardrail(invoice.review);
      return {
        finalized: acc.finalized + (invoice.review.finalizedAt ? 1 : 0),
        highFlags: acc.highFlags + guardrail.unresolvedHighSeverityCount,
        pendingProposals: acc.pendingProposals + guardrail.pendingProposalCount,
        total: acc.total + 1,
      };
    },
    { finalized: 0, highFlags: 0, pendingProposals: 0, total: 0 }
  );
}
