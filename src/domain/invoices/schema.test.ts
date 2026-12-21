import { describe, expect, it } from "vitest";
import {
  formatEuroAmount,
  formatInvoiceStatus,
  invoiceCategorySchema,
  invoiceRiskLevelSchema,
  invoiceStatusSchema,
  sourceDocumentSchema,
} from "#/domain/invoices/schema";
import { createSeedInvoices } from "#/domain/invoices/seed";

const INVOICE_ID_REGEX = /^INV-2026-\d{4}$/u;

describe("invoice domain formatters", () => {
  it("formats known workflow statuses to human labels and falls back gracefully", () => {
    expect(formatInvoiceStatus("pending_review")).toBe("Pending Review");
    expect(formatInvoiceStatus("ready_for_approval")).toBe(
      "Ready for Approval"
    );
    expect(formatInvoiceStatus("needs_clarification")).toBe(
      "Needs Clarification"
    );
    expect(formatInvoiceStatus("approved")).toBe("Approved");
    expect(formatInvoiceStatus("rejected")).toBe("Rejected");
    expect(formatInvoiceStatus("custom_hold_state")).toBe("custom hold state");
  });

  it("formats numeric EUR strings consistently and handles non-numeric fallbacks", () => {
    expect(formatEuroAmount("1440.00")).toBe("€1,440.00");
    expect(formatEuroAmount("€648.5")).toBe("€648.50");
    expect(formatEuroAmount("0")).toBe("€0.00");
    expect(formatEuroAmount("TBD")).toBe("€TBD");
  });
});

describe("createSeedInvoices", () => {
  it("returns 7 unique INV-2026-* European compliance invoices with valid evidence and policy clauses", () => {
    const firstBatch = createSeedInvoices();
    const secondBatch = createSeedInvoices();

    expect(firstBatch).toHaveLength(7);
    expect(firstBatch[0]).not.toBe(secondBatch[0]);

    const ids = new Set<string>();
    for (const invoice of firstBatch) {
      expect(invoice.id).toMatch(INVOICE_ID_REGEX);
      ids.add(invoice.id);

      expect(invoice.currency).toBe("EUR");
      expect(invoiceRiskLevelSchema.safeParse(invoice.riskLevel).success).toBe(
        true
      );
      expect(
        invoiceCategorySchema.safeParse(invoice.review.fields.category).success
      ).toBe(true);
      expect(
        invoiceStatusSchema.safeParse(invoice.review.fields.status).success
      ).toBe(true);

      const hasEvidenceDoc = invoice.documents.some(
        (doc) => doc.kind === "document"
      );
      const hasPolicyDoc = invoice.documents.some(
        (doc) => doc.kind === "policy"
      );
      expect(hasEvidenceDoc).toBe(true);
      expect(hasPolicyDoc).toBe(true);

      for (const doc of invoice.documents) {
        expect(sourceDocumentSchema.safeParse(doc).success).toBe(true);
      }
    }

    expect(ids.size).toBe(7);
  });
});
