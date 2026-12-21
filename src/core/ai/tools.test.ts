import { describe, expect, it } from "vitest";
import {
  AGENT_TOOL_NAMES,
  draftFollowUpToolDef,
  flagDiscrepancyToolDef,
  proposeFieldUpdateToolDef,
  validateToolInvocation,
} from "#/core/ai/tools";
import { agentRunRequestSchema } from "#/core/ai/types";

describe("validateToolInvocation & tool definitions", () => {
  it("registers the 3 expected agent tool names", () => {
    expect(AGENT_TOOL_NAMES).toEqual([
      "flag_discrepancy",
      "propose_field_update",
      "draft_follow_up",
    ]);
    expect(flagDiscrepancyToolDef.name).toBe("flag_discrepancy");
    expect(proposeFieldUpdateToolDef.name).toBe("propose_field_update");
    expect(draftFollowUpToolDef.name).toBe("draft_follow_up");
  });

  it("validates well-formed payloads for all three agent tools", () => {
    const disc = validateToolInvocation("flag_discrepancy", {
      explanation: "Receipt TTC exceeds submitted total",
      field: "amount",
      id: "disc-1",
      severity: "high",
      sourceDocumentId: "doc-148-receipt",
      sourceQuote: "Total TTC: €648.50",
      title: "Total mismatch",
    });
    expect(disc.ok).toBe(true);

    const prop = validateToolInvocation("propose_field_update", {
      currentValue: "412.00",
      field: "amount",
      id: "prop-1",
      proposedValue: "648.50",
      reason: "Match receipt TTC",
      sourceDocumentId: "doc-148-receipt",
      sourceQuote: "Total TTC: €648.50",
    });
    expect(prop.ok).toBe(true);

    const draft = validateToolInvocation("draft_follow_up", {
      body: "Please attach attendee roster.",
      id: "draft-1",
      recipient: "marc.delacroix@fidacta-demo.eu",
      referencedIssues: ["disc-1"],
      subject: "Clarification for INV-2026-0148",
    });
    expect(draft.ok).toBe(true);
  });

  it("rejects malformed tool payloads and unknown tool names with clear error messages", () => {
    const badDisc = validateToolInvocation("flag_discrepancy", {
      field: "amount",
      id: "",
    });
    expect(badDisc.ok).toBe(false);

    const badProp = validateToolInvocation("propose_field_update", {
      field: "non_editable_field",
    });
    expect(badProp.ok).toBe(false);

    const badDraft = validateToolInvocation("draft_follow_up", {
      body: "Body",
      id: "draft-1",
      recipient: "invalid-email",
      referencedIssues: [],
      subject: "Subject",
    });
    expect(badDraft.ok).toBe(false);

    expect(validateToolInvocation("drop_database", {})).toEqual({
      error: "Unknown tool name: drop_database",
      ok: false,
    });
  });
});

describe("agentRunRequestSchema", () => {
  it("validates bounded invoice analysis requests and rejects oversized or invalid payloads", () => {
    const valid = agentRunRequestSchema.safeParse({
      action: "check_policy",
      invoiceId: "INV-2026-0148",
      invoiceSnapshot: {
        documents: [
          {
            content: "Total TTC: €648.50",
            id: "doc-148-receipt",
            kind: "document",
            title: "Receipt BN-2026-8821.txt",
          },
        ],
        existingDiscrepancyIds: [],
        fields: {
          amount: "412.00",
          category: "Software & Subscriptions",
          date: "2026-12-16",
          status: "pending_review",
          tax_id: "FR48829103412",
          vendor: "Brasserie Nordique SAS",
        },
        id: "INV-2026-0148",
        submitterName: "Marc-Antoine Delacroix",
        vendorEmail: "marc.delacroix@fidacta-demo.eu",
      },
    });
    expect(valid.success).toBe(true);

    const emptyDocs = agentRunRequestSchema.safeParse({
      action: "check_policy",
      invoiceId: "INV-2026-0148",
      invoiceSnapshot: {
        documents: [],
        existingDiscrepancyIds: [],
        fields: {
          amount: "412.00",
          category: "Software & Subscriptions",
          date: "2026-12-16",
          status: "pending_review",
          tax_id: "FR48829103412",
          vendor: "Brasserie Nordique SAS",
        },
        id: "INV-2026-0148",
        submitterName: "Marc-Antoine Delacroix",
        vendorEmail: "not-an-email",
      },
    });
    expect(emptyDocs.success).toBe(false);
  });
});
