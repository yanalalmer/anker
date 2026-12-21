import { z } from "zod";
import type { ReviewableFieldKey } from "#/core/audit/types";

const AMOUNT_PATTERN = /^\d+(?:\.\d{1,2})?$/u;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
const EU_VAT_PATTERN = /^[A-Z]{2}[0-9A-Z]{8,12}$/u;
const SWISS_UID_PATTERN = /^CHE-\d{3}\.\d{3}\.\d{3}(?:\s?(?:MWST|TVA|IVA))?$/u;

function isValidTaxId(value: string): boolean {
  if (value.length === 0) {
    return true;
  }
  return EU_VAT_PATTERN.test(value) || SWISS_UID_PATTERN.test(value);
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export const reviewFormSchema = z.object({
  amount: z
    .string()
    .trim()
    .regex(AMOUNT_PATTERN, "Enter a valid numeric EUR amount (e.g. 648.50)"),
  category: z.string().trim().min(1, "Category is required"),
  date: z
    .string()
    .trim()
    .refine(isValidIsoDate, "Enter a valid ISO date (YYYY-MM-DD)"),
  status: z.string().trim().min(1, "Status is required"),
  tax_id: z
    .string()
    .trim()
    .refine(
      isValidTaxId,
      "Enter a valid EU VAT ID (e.g. DE319482710) or Swiss UID"
    ),
  vendor: z.string().trim().min(1, "Vendor name is required"),
});

export const FIELD_LABELS: Readonly<Record<ReviewableFieldKey, string>> = {
  amount: "Invoice Amount (EUR)",
  category: "Expense Category",
  date: "Invoice Date",
  status: "Workflow Status",
  tax_id: "EU VAT / Tax ID",
  vendor: "Vendor Legal Name",
};

export const ORDERED_FIELDS: readonly ReviewableFieldKey[] = [
  "vendor",
  "amount",
  "category",
  "date",
  "tax_id",
  "status",
];
