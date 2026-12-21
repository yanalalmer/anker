import { z } from "zod";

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
  id: z.string().trim().min(1),
  field: discrepancyFieldSchema,
  severity: discrepancySeveritySchema,
  title: z.string().trim().min(1),
  explanation: z.string().trim().min(1),
  sourceQuote: z.string().trim().min(1),
  sourceDocumentId: z.string().trim().min(1),
});

export const proposeFieldUpdateSchema = z.object({
  id: z.string().trim().min(1),
  field: editableFieldSchema,
  currentValue: z.string(),
  proposedValue: z.string().trim().min(1),
  reason: z.string().trim().min(1),
  sourceQuote: z.string().trim().min(1),
  sourceDocumentId: z.string().trim().min(1),
});

export const draftFollowUpSchema = z.object({
  id: z.string().trim().min(1),
  recipient: z
    .string()
    .trim()
    .pipe(z.email("recipient must be a valid email address")),
  subject: z.string().trim().min(1),
  body: z.string().trim().min(1),
  referencedIssues: z.array(z.string().trim().min(1)).min(1),
});

export type DiscrepancyField = z.infer<typeof discrepancyFieldSchema>;
export type DiscrepancySeverity = z.infer<typeof discrepancySeveritySchema>;
export type EditableProposalField = z.infer<typeof editableFieldSchema>;
export type FlagDiscrepancyPayload = z.infer<typeof flagDiscrepancySchema>;
export type ProposeFieldUpdatePayload = z.infer<
  typeof proposeFieldUpdateSchema
>;
export type DraftFollowUpPayload = z.infer<typeof draftFollowUpSchema>;
