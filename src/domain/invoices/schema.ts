import { z } from "zod";
import type { ReviewRecordState } from "#/core/audit/types";

export const INVOICE_CATEGORIES = [
  "Software & Subscriptions",
  "Client Entertainment & Meals",
  "Travel & Lodging",
  "External Consulting",
  "Hardware & Equipment",
] as const;

export const INVOICE_STATUSES = [
  "pending_review",
  "ready_for_approval",
  "needs_clarification",
  "approved",
  "rejected",
] as const;

export const INVOICE_RISK_LEVELS = ["low", "medium", "high"] as const;

export const invoiceCategorySchema = z.enum(INVOICE_CATEGORIES);
export const invoiceStatusSchema = z.enum(INVOICE_STATUSES);
export const invoiceRiskLevelSchema = z.enum(INVOICE_RISK_LEVELS);

export const sourceDocumentSchema = z.object({
  content: z.string().min(1),
  id: z.string().min(1),
  kind: z.enum(["document", "policy"]),
  referenceCode: z.string().min(1),
  title: z.string().min(1),
});

export type InvoiceCategory = z.infer<typeof invoiceCategorySchema>;
export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>;
export type InvoiceRiskLevel = z.infer<typeof invoiceRiskLevelSchema>;
export type SourceDocument = z.infer<typeof sourceDocumentSchema>;

export interface InvoiceRecord {
  readonly currency: "EUR";
  readonly documents: readonly SourceDocument[];
  readonly id: string;
  readonly review: ReviewRecordState;
  readonly riskLevel: InvoiceRiskLevel;
  readonly submittedAt: string;
  readonly submitterDepartment: string;
  readonly submitterName: string;
  readonly summary: string;
  readonly title: string;
  readonly vendorEmail: string;
}

export const INVOICE_STATUS_LABELS: Readonly<Record<InvoiceStatus, string>> = {
  approved: "Approved",
  needs_clarification: "Needs Clarification",
  pending_review: "Pending Review",
  ready_for_approval: "Ready for Approval",
  rejected: "Rejected",
};

const UNDERSCORE_REGEX = /_/gu;
const NON_NUMERIC_AMOUNT_REGEX = /[^0-9.-]/gu;

const EURO_FORMATTER = new Intl.NumberFormat("en-IE", {
  currency: "EUR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
  style: "currency",
});

export function formatInvoiceStatus(status: string): string {
  if (status in INVOICE_STATUS_LABELS) {
    return INVOICE_STATUS_LABELS[status as InvoiceStatus];
  }
  return status.replace(UNDERSCORE_REGEX, " ");
}

export function formatEuroAmount(amount: string): string {
  const numeric = Number.parseFloat(
    amount.replace(NON_NUMERIC_AMOUNT_REGEX, "")
  );
  if (Number.isNaN(numeric)) {
    return `€${amount}`;
  }
  return EURO_FORMATTER.format(numeric);
}
