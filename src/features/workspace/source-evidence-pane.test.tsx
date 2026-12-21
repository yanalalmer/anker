import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { SourceDocument } from "#/domain/invoices/schema";
import { SourceEvidencePane } from "#/features/workspace/source-evidence-pane";

const SAMPLE_DOCS: readonly SourceDocument[] = [
  {
    content: [
      "REÇU FISCAL — BRASSERIE NORDIQUE SAS",
      "Total TTC: €648.50",
    ].join("\n"),
    id: "doc-148-receipt",
    kind: "document",
    referenceCode: "BN-2026-8821",
    title: "Receipt BN-2026-8821.txt",
  },
  {
    content:
      "POLICY CLAUSE POL-MEALS-04: Client meals are capped at €100.00 per attendee.",
    id: "pol-meals-04",
    kind: "policy",
    referenceCode: "POL-MEALS-04",
    title: "POL-MEALS-04 — Client Entertainment & Meals",
  },
];

describe("SourceEvidencePane", () => {
  it("renders document and policy tabs and switches active source on click", async () => {
    const user = userEvent.setup();
    const onSelectDocument = vi.fn();

    render(
      <SourceEvidencePane
        activeDocumentId="doc-148-receipt"
        activeHighlight={null}
        documents={SAMPLE_DOCS}
        onClearHighlight={vi.fn()}
        onSelectDocument={onSelectDocument}
      />
    );

    expect(screen.getByText("2 sources")).toBeInTheDocument();
    expect(screen.getByText("Receipt BN-2026-8821.txt")).toBeInTheDocument();
    expect(screen.getByText("Evidence")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "POL-MEALS-04" }));
    expect(onSelectDocument).toHaveBeenCalledWith("pol-meals-04");
  });

  it("highlights a verbatim quote inside <mark>, scrolls into view, and clears highlight", async () => {
    const user = userEvent.setup();
    const onClearHighlight = vi.fn();
    const scrollSpy = vi.spyOn(Element.prototype, "scrollIntoView");

    render(
      <SourceEvidencePane
        activeDocumentId="doc-148-receipt"
        activeHighlight={{
          documentId: "doc-148-receipt",
          field: "amount",
          label: "Proposed Claim Amount update",
          quote: "Total TTC: €648.50",
        }}
        documents={SAMPLE_DOCS}
        onClearHighlight={onClearHighlight}
        onSelectDocument={vi.fn()}
      />
    );

    expect(screen.getByText("Grounded Citation")).toBeInTheDocument();
    expect(
      screen.getByText("Proposed Claim Amount update")
    ).toBeInTheDocument();

    const mark = screen.getByText("Total TTC: €648.50");
    expect(mark.tagName).toBe("MARK");
    expect(mark).toHaveAttribute("data-highlight-active", "true");
    expect(scrollSpy).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Clear highlight" }));
    expect(onClearHighlight).toHaveBeenCalledOnce();
  });

  it("displays a safe warning when a quote cannot be matched verbatim and handles empty document lists", () => {
    const { rerender } = render(
      <SourceEvidencePane
        activeDocumentId="pol-meals-04"
        activeHighlight={{
          documentId: "pol-meals-04",
          label: "Non-verbatim summary",
          quote: "Paraphrased text not in policy",
        }}
        documents={SAMPLE_DOCS}
        onClearHighlight={vi.fn()}
        onSelectDocument={vi.fn()}
      />
    );

    expect(
      screen.getByText("Exact quote not found verbatim in this document.")
    ).toBeInTheDocument();
    expect(screen.getByText("Policy Clause")).toBeInTheDocument();

    rerender(
      <SourceEvidencePane
        activeDocumentId=""
        activeHighlight={null}
        documents={[]}
        onClearHighlight={vi.fn()}
        onSelectDocument={vi.fn()}
      />
    );

    expect(
      screen.getByText("No source documents attached.")
    ).toBeInTheDocument();
  });
});
