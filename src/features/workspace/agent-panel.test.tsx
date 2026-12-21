import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { PublicAiRuntimeInfo } from "#/core/ai/config";
import type { AgentAction } from "#/core/ai/types";
import { reviewStateReducer } from "#/core/audit/reducer";
import type { ReviewRecordState } from "#/core/audit/types";
import { createSeedInvoices } from "#/domain/invoices/seed";
import type { WorkspacePanelTab } from "#/features/workspace/agent-panel";
import { AgentPanel } from "#/features/workspace/agent-panel";

const TIMESTAMP = "2026-12-21T10:00:00.000Z";
const MODEL = "openai/gpt-4o-mini";

const LIVE_RUNTIME: PublicAiRuntimeInfo = {
  baseUrlHost: "openrouter.ai",
  configured: true,
  model: MODEL,
};

function createReviewWithTraceAndDraft(): ReviewRecordState {
  const seed = createSeedInvoices().find(
    (invoice) => invoice.id === "INV-2026-0148"
  );
  if (!seed) {
    throw new Error("Expected seed invoice");
  }

  let state = reviewStateReducer(seed.review, {
    model: MODEL,
    step: {
      detail: "Loaded 2 documents for INV-2026-0148.",
      documentId: "doc-148-receipt",
      label: "Inspecting source evidence",
      status: "completed",
      stepId: "step-inspect",
      timestamp: TIMESTAMP,
    },
    type: "RECORD_TRACE_STEP",
  });

  state = reviewStateReducer(state, {
    model: MODEL,
    payload: {
      body: "Please attach attendee roster for the dinner.",
      id: "draft-1",
      recipient: "marc.delacroix@fidacta-demo.eu",
      referencedIssues: ["disc-meals-1"],
      subject: "Clarification requested for INV-2026-0148",
    },
    timestamp: TIMESTAMP,
    type: "APPLY_AI_DRAFT",
  });

  return state;
}

function AgentPanelHarness({
  initialReview,
  initialTab = "trace",
  onRunAgent,
  onSelectTraceDocument,
  runtime,
}: {
  readonly initialReview: ReviewRecordState;
  readonly initialTab?: WorkspacePanelTab;
  readonly onRunAgent: (action: AgentAction, instruction?: string) => void;
  readonly onSelectTraceDocument: (documentId: string) => void;
  readonly runtime: PublicAiRuntimeInfo | null;
}) {
  const [review, setReview] = useState<ReviewRecordState>(initialReview);
  const [tab, setTab] = useState<WorkspacePanelTab>(initialTab);

  return (
    <AgentPanel
      activeTab={tab}
      onApproveDraft={() =>
        setReview((current) =>
          reviewStateReducer(current, {
            timestamp: TIMESTAMP,
            type: "APPROVE_DRAFT",
          })
        )
      }
      onRejectDraft={() =>
        setReview((current) =>
          reviewStateReducer(current, {
            timestamp: TIMESTAMP,
            type: "REJECT_DRAFT",
          })
        )
      }
      onRunAgent={onRunAgent}
      onSelectTraceDocument={onSelectTraceDocument}
      onTabChange={setTab}
      onUpdateDraft={(draft) =>
        setReview((current) =>
          reviewStateReducer(current, {
            ...draft,
            timestamp: TIMESTAMP,
            type: "UPDATE_DRAFT",
          })
        )
      }
      review={review}
      runStatus={{ error: null, isRunning: false, summary: "Review complete." }}
      runtime={runtime}
    />
  );
}

describe("AgentPanel", () => {
  it("disables agent triggers and displays .env.local guidance when OPENROUTER_API_KEY is missing", () => {
    render(
      <AgentPanelHarness
        initialReview={createReviewWithTraceAndDraft()}
        onRunAgent={vi.fn()}
        onSelectTraceDocument={vi.fn()}
        runtime={{ ...LIVE_RUNTIME, configured: false }}
      />
    );

    expect(screen.getByText("Key Required")).toBeInTheDocument();
    expect(screen.getByText("OPENROUTER_API_KEY")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Run Policy & Document Check" })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Draft Clarification Email" })
    ).toBeDisabled();
  });

  it("triggers policy check, draft generation, custom instructions, and trace document links", async () => {
    const user = userEvent.setup();
    const onRunAgent = vi.fn();
    const onSelectTraceDocument = vi.fn();

    render(
      <AgentPanelHarness
        initialReview={createReviewWithTraceAndDraft()}
        onRunAgent={onRunAgent}
        onSelectTraceDocument={onSelectTraceDocument}
        runtime={LIVE_RUNTIME}
      />
    );

    expect(screen.getByTestId("execution-trace-model")).toHaveTextContent(
      MODEL
    );

    await user.click(
      screen.getByRole("button", { name: "Run Policy & Document Check" })
    );
    expect(onRunAgent).toHaveBeenCalledWith("check_policy");

    await user.click(
      screen.getByRole("button", { name: "Draft Clarification Email" })
    );
    expect(onRunAgent).toHaveBeenCalledWith("draft_followup");

    await user.type(
      screen.getByRole("textbox", { name: "Contextual agent instruction" }),
      "  Verify French TVA breakdown  "
    );
    await user.click(
      screen.getByRole("button", { name: "Run contextual instruction" })
    );
    expect(onRunAgent).toHaveBeenCalledWith(
      "custom",
      "Verify French TVA breakdown"
    );

    await user.click(
      screen.getByRole("button", { name: "Open doc-148-receipt" })
    );
    expect(onSelectTraceDocument).toHaveBeenCalledWith("doc-148-receipt");
  });

  it("edits and approves clarification email drafts and appends entries to the Audit tab", async () => {
    const user = userEvent.setup();

    render(
      <AgentPanelHarness
        initialReview={createReviewWithTraceAndDraft()}
        initialTab="draft"
        onRunAgent={vi.fn()}
        onSelectTraceDocument={vi.fn()}
        runtime={LIVE_RUNTIME}
      />
    );

    const subjectInput = screen.getByLabelText("Subject");
    expect(subjectInput).toHaveValue(
      "Clarification requested for INV-2026-0148"
    );

    await user.clear(subjectInput);
    await user.type(subjectInput, "Updated subject for INV-2026-0148");

    expect(
      screen.getByRole("button", { name: "Save Draft Edits" })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Approve & Mark Ready" })
    );
    expect(screen.getByText("Approved & Ready")).toBeInTheDocument();
    expect(subjectInput).toBeDisabled();

    // Switch to Audit tab and verify immutable audit trail entries
    await user.click(screen.getByRole("tab", { name: "Audit (3)" }));
    expect(screen.getByText("HUMAN_APPROVED")).toBeInTheDocument();
    expect(screen.getByText("HUMAN_EDITED")).toBeInTheDocument();
    expect(screen.getByText("AI_PROPOSED")).toBeInTheDocument();
  });
});
