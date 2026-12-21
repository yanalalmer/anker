import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { reviewStateReducer } from "#/core/audit/reducer";
import type { InvoiceRecord } from "#/domain/invoices/schema";
import { createSeedInvoices } from "#/domain/invoices/seed";
import type { QueueFilterParams } from "#/features/queue/invoice-queue-table";
import { InvoiceQueueTable } from "#/features/queue/invoice-queue-table";

function QueueTableHarness({
  initialFilters,
  invoices,
  onTrackFilters,
}: {
  readonly initialFilters: QueueFilterParams;
  readonly invoices: readonly InvoiceRecord[];
  readonly onTrackFilters: (next: QueueFilterParams) => void;
}) {
  const [filters, setFilters] = useState<QueueFilterParams>(initialFilters);
  return (
    <InvoiceQueueTable
      filters={filters}
      invoices={invoices}
      onFiltersChange={(next) => {
        onTrackFilters(next);
        setFilters(next);
      }}
    />
  );
}

async function renderQueueTable(
  invoices: readonly InvoiceRecord[] = createSeedInvoices(),
  initialFilters: QueueFilterParams = {}
) {
  let latestFilters = initialFilters;

  const rootRoute = createRootRoute({
    component: () => (
      <QueueTableHarness
        initialFilters={initialFilters}
        invoices={invoices}
        onTrackFilters={(next) => {
          latestFilters = next;
        }}
      />
    ),
  });

  const indexRoute = createRoute({
    component: () => null,
    getParentRoute: () => rootRoute,
    path: "/",
  });

  const invoiceRoute = createRoute({
    component: () => <div>Invoice Workspace</div>,
    getParentRoute: () => rootRoute,
    path: "/invoices/$invoiceId",
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute.addChildren([indexRoute, invoiceRoute]),
  });

  await router.load();
  render(<RouterProvider router={router} />);

  return {
    getFilters: () => latestFilters,
    router,
  };
}

describe("InvoiceQueueTable", () => {
  it("renders seeded invoices and filters by search query, risk pill, status pill, and clear button", async () => {
    const user = userEvent.setup();
    await renderQueueTable();

    expect(screen.getByText("INV-2026-0142")).toBeInTheDocument();
    expect(screen.getByText("INV-2026-0148")).toBeInTheDocument();

    // Filter by High risk
    await user.click(screen.getByRole("button", { name: "High" }));
    expect(screen.queryByText("INV-2026-0142")).not.toBeInTheDocument();
    expect(screen.getByText("INV-2026-0148")).toBeInTheDocument();

    // Filter by Clarification status
    await user.click(screen.getByRole("button", { name: "Clarification" }));
    expect(screen.queryByText("INV-2026-0148")).not.toBeInTheDocument();
    expect(screen.getByText("INV-2026-0171")).toBeInTheDocument();

    // Search query leading to empty state
    await user.type(
      screen.getByRole("textbox", { name: "Search invoices" }),
      "nonexistent-vendor"
    );
    expect(
      screen.getByText("No invoices match the active filters.")
    ).toBeInTheDocument();

    // Clear all 3 active filters
    await user.click(screen.getByRole("button", { name: "Clear filters (3)" }));
    expect(screen.getByText("INV-2026-0142")).toBeInTheDocument();
  });

  it("sorts columns via header buttons and navigates to invoice workspace on row click", async () => {
    const user = userEvent.setup();
    const { getFilters, router } = await renderQueueTable();

    await user.click(screen.getByRole("button", { name: "Amount" }));
    expect(getFilters().sortBy).toBe("amount");

    await user.click(screen.getByText("Brasserie Nordique SAS"));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/invoices/INV-2026-0148");
    });
  });

  it("renders AI triage badges for unanalyzed, flagged/proposed, clear, and finalized invoices", async () => {
    const [cleanSeed, flaggedSeed, clearSeed, finalizedSeed] =
      createSeedInvoices();
    if (!(cleanSeed && flaggedSeed && clearSeed && finalizedSeed)) {
      throw new Error("Expected at least 4 seed invoices");
    }

    let flaggedReview = reviewStateReducer(flaggedSeed.review, {
      model: "openai/gpt-4o-mini",
      payload: {
        explanation: "Cap exceeded",
        field: "policy_compliance",
        id: "disc-1",
        severity: "high",
        sourceDocumentId: "pol-meals-04",
        sourceQuote: "capped at €100.00",
        title: "Cap exceeded",
      },
      timestamp: "2026-12-21T09:00:00.000Z",
      type: "APPLY_AI_DISCREPANCY",
    });
    flaggedReview = reviewStateReducer(flaggedReview, {
      model: "openai/gpt-4o-mini",
      payload: {
        currentValue: "412.00",
        field: "amount",
        id: "prop-1",
        proposedValue: "648.50",
        reason: "Match TTC",
        sourceDocumentId: "doc-148-receipt",
        sourceQuote: "Total TTC: €648.50",
      },
      timestamp: "2026-12-21T09:00:00.000Z",
      type: "APPLY_AI_PROPOSAL",
    });

    const clearReview = reviewStateReducer(clearSeed.review, {
      model: "openai/gpt-4o-mini",
      type: "RESET_TRACE",
    });

    const finalizedReview = reviewStateReducer(finalizedSeed.review, {
      outcome: "approved",
      timestamp: "2026-12-21T09:00:00.000Z",
      type: "FINALIZE_INVOICE",
    });

    await renderQueueTable([
      cleanSeed,
      { ...flaggedSeed, review: flaggedReview },
      { ...clearSeed, review: clearReview },
      { ...finalizedSeed, review: finalizedReview },
    ]);

    expect(screen.getByText("Not analyzed")).toBeInTheDocument();
    expect(screen.getByText("1 high")).toBeInTheDocument();
    expect(screen.getByText("1 proposed")).toBeInTheDocument();
    expect(screen.getByText("Clear")).toBeInTheDocument();
    expect(screen.getByText("Finalized")).toBeInTheDocument();
  });
});
