import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "#/components/ui/tooltip";
import { reviewStateReducer } from "#/core/audit/reducer";
import type { InvoiceRecord } from "#/domain/invoices/schema";
import { createSeedInvoices } from "#/domain/invoices/seed";
import type { WorkspacePanelTab } from "#/features/workspace/agent-panel";
import { AgenticWorkspace } from "#/features/workspace/agentic-workspace";

const TIMESTAMP = "2026-12-21T10:12:00.000Z";
const MODEL = "openai/gpt-4o-mini";

function createGuardedInvoice(): InvoiceRecord {
  const seed = createSeedInvoices().find(
    (invoice) => invoice.id === "INV-2026-0148"
  );
  if (!seed) {
    throw new Error("Expected seed INV-2026-0148");
  }

  let review = reviewStateReducer(seed.review, {
    model: MODEL,
    payload: {
      explanation: "Alcohol spend exceeds €80.00 policy cap.",
      field: "policy_compliance",
      id: "disc-meals-cap",
      severity: "high",
      sourceDocumentId: "pol-meals-04",
      sourceQuote: "alcohol spend may not exceed €80.00 per receipt",
      title: "Alcohol threshold exceeded",
    },
    timestamp: TIMESTAMP,
    type: "APPLY_AI_DISCREPANCY",
  });

  review = reviewStateReducer(review, {
    model: MODEL,
    payload: {
      currentValue: "412.00",
      field: "amount",
      id: "prop-total",
      proposedValue: "648.50",
      reason: "Match receipt Total TTC.",
      sourceDocumentId: "doc-148-receipt",
      sourceQuote: "Total TTC: €648.50",
    },
    timestamp: TIMESTAMP,
    type: "APPLY_AI_PROPOSAL",
  });

  return {
    ...seed,
    review,
  };
}

function WorkspaceHarness({
  initialInvoice,
  onBackToQueue = vi.fn(),
}: {
  readonly initialInvoice: InvoiceRecord;
  readonly onBackToQueue?: () => void;
}) {
  const [invoice, setInvoice] = useState<InvoiceRecord>(initialInvoice);
  const [tab, setTab] = useState<WorkspacePanelTab>("trace");

  return (
    <TooltipProvider>
      <AgenticWorkspace
        activeTab={tab}
        invoice={invoice}
        onBackToQueue={onBackToQueue}
        onDispatchAction={(action) =>
          setInvoice((current) => ({
            ...current,
            review: reviewStateReducer(current.review, action),
          }))
        }
        onRunAgent={vi.fn()}
        onTabChange={setTab}
        runStatus={{ error: null, isRunning: false, summary: null }}
        runtime={{
          baseUrlHost: "openrouter.ai",
          configured: true,
          model: MODEL,
        }}
      />
    </TooltipProvider>
  );
}

describe("AgenticWorkspace end-to-end human-in-the-loop lifecycle", () => {
  it("guards finalization, grounds quotes across panes, unlocks after resolving blockers, and locks state on Approve", async () => {
    const user = userEvent.setup();

    render(<WorkspaceHarness initialInvoice={createGuardedInvoice()} />);

    // Both finalization actions start locked behind the guardrail (2 blockers)
    expect(
      screen.getByRole("button", { name: "Approve Invoice (2 unresolved)" })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Reject Invoice" })
    ).toBeDisabled();

    // Clicking the discrepancy quote switches the left Evidence Pane to POL-MEALS-04 and highlights the verbatim span
    await user.click(
      screen.getByText("“alcohol spend may not exceed €80.00 per receipt”")
    );
    expect(
      screen.getByText("POL-MEALS-04 — Client Entertainment & Meals")
    ).toBeInTheDocument();
    const highlightedMark = screen.getByText(
      "alcohol spend may not exceed €80.00 per receipt"
    );
    expect(highlightedMark.tagName).toBe("MARK");

    // Resolve the high-severity discrepancy (1 blocker remaining)
    await user.click(screen.getByRole("button", { name: "Mark Resolved" }));
    expect(
      screen.getByRole("button", { name: "Approve Invoice (1 unresolved)" })
    ).toBeDisabled();

    // Accept the AI field proposal -> input updates to 648.50 and both finalization buttons unlock
    await user.click(
      screen.getByRole("button", { name: "Accept AI proposal for amount" })
    );
    expect(screen.getByLabelText("Invoice Amount (EUR)")).toHaveValue("648.50");

    const approveButton = screen.getByRole("button", {
      name: "Approve Invoice",
    });
    expect(approveButton).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Reject Invoice" })
    ).toBeEnabled();

    // Finalize as Approved -> locks workspace into read-only state and logs full audit trail
    await user.click(approveButton);

    expect(
      screen.getByText("Approved by Compliance Reviewer")
    ).toBeInTheDocument();
    expect(screen.getByText("Read-only (finalized)")).toBeInTheDocument();
    expect(screen.getByLabelText("Invoice Amount (EUR)")).toBeDisabled();

    // Audit trail records 2 AI proposals + 2 human resolutions + 1 finalization = 5 entries
    await user.click(screen.getByRole("tab", { name: "Audit (5)" }));
    expect(
      screen.getByText(
        "Invoice finalized as approved after resolving all pending items."
      )
    ).toBeInTheDocument();
  });

  it("supports finalizing an invoice as Rejected once guardrails are clear", async () => {
    const user = userEvent.setup();
    const cleanInvoice = createSeedInvoices().find(
      (invoice) => invoice.id === "INV-2026-0142"
    );
    if (!cleanInvoice) {
      throw new Error("Expected seed INV-2026-0142");
    }

    render(<WorkspaceHarness initialInvoice={cleanInvoice} />);

    const rejectButton = screen.getByRole("button", { name: "Reject Invoice" });
    expect(rejectButton).toBeEnabled();

    await user.click(rejectButton);

    expect(
      screen.getByText("Rejected by Compliance Reviewer")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Workflow Status" })
    ).toHaveTextContent("Rejected");
    expect(screen.getByLabelText("Vendor Legal Name")).toBeDisabled();
  });
});
