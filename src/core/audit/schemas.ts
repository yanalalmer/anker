import { z } from "zod";

export const ALLOWED_INVOICE_CATEGORIES = [
  "Software & Subscriptions",
  "Client Entertainment & Meals",
  "Travel & Lodging",
  "External Consulting",
  "Hardware & Equipment",
] as const;

export const ALLOWED_INVOICE_STATUSES = [
  "pending_review",
  "ready_for_approval",
  "needs_clarification",
  "approved",
  "rejected",
] as const;

const ALLOWED_CATEGORY_SET = new Set<string>(ALLOWED_INVOICE_CATEGORIES);
const ALLOWED_STATUS_SET = new Set<string>(ALLOWED_INVOICE_STATUSES);

export const discrepancyFieldSchema = z.enum([
  "amount",
  "vendor",
  "category",
  "date",
  "tax_id",
  "policy_compliance",
]);

export const discrepancySeveritySchema = z.enum(["low", "medium", "high"]);

export const editableFieldSchema = z.enum([
  "amount",
  "vendor",
  "category",
  "tax_id",
  "status",
]);

export const flagDiscrepancySchema = z.object({
  explanation: z.string().trim().min(1),
  field: discrepancyFieldSchema,
  id: z.string().trim().min(1),
  severity: discrepancySeveritySchema,
  sourceDocumentId: z.string().trim().min(1),
  sourceQuote: z.string().trim().min(1),
  title: z.string().trim().min(1),
});

export const proposeFieldUpdateSchema = z
  .object({
    currentValue: z.string(),
    field: editableFieldSchema,
    id: z.string().trim().min(1),
    proposedValue: z.string().trim().min(1),
    reason: z.string().trim().min(1),
    sourceDocumentId: z.string().trim().min(1),
    sourceQuote: z.string().trim().min(1),
  })
  .superRefine((data, ctx) => {
    if (
      data.field === "status" &&
      !ALLOWED_STATUS_SET.has(data.proposedValue)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `Invalid status "${data.proposedValue}". Must be one of: ${ALLOWED_INVOICE_STATUSES.join(", ")}`,
        path: ["proposedValue"],
      });
    }
    if (
      data.field === "category" &&
      !ALLOWED_CATEGORY_SET.has(data.proposedValue)
    ) {
      ctx.addIssue({
        code: "custom",
        message: `Invalid category "${data.proposedValue}". Must be one of: ${ALLOWED_INVOICE_CATEGORIES.join(", ")}`,
        path: ["proposedValue"],
      });
    }
  });

export const draftFollowUpSchema = z.object({
  body: z.string().trim().min(1),
  id: z.string().trim().min(1),
  recipient: z
    .string()
    .trim()
    .pipe(z.email("recipient must be a valid email address")),
  referencedIssues: z.array(z.string().trim().min(1)).min(1),
  subject: z.string().trim().min(1),
});

export type DiscrepancyField = z.infer<typeof discrepancyFieldSchema>;
export type DiscrepancySeverity = z.infer<typeof discrepancySeveritySchema>;
export type EditableProposalField = z.infer<typeof editableFieldSchema>;
export type FlagDiscrepancyPayload = z.infer<typeof flagDiscrepancySchema>;
export type ProposeFieldUpdatePayload = z.infer<
  typeof proposeFieldUpdateSchema
>;
export type DraftFollowUpPayload = z.infer<typeof draftFollowUpSchema>;
