import { z } from "zod";
import type {
  DraftFollowUpPayload,
  FlagDiscrepancyPayload,
  ProposeFieldUpdatePayload,
} from "#/core/audit/schemas";
import type { AiRuntimeConfig } from "./config";

export const agentActionSchema = z.enum([
  "check_policy",
  "draft_followup",
  "custom",
]);

export const agentDocumentSnapshotSchema = z.object({
  content: z.string().min(1).max(20_000),
  id: z.string().min(1),
  kind: z.enum(["document", "policy"]),
  title: z.string().min(1).max(200),
});

export const invoiceSnapshotSchema = z.object({
  documents: z.array(agentDocumentSnapshotSchema).min(1).max(12),
  existingDiscrepancyIds: z.array(z.string().max(80)).max(50),
  fields: z.object({
    amount: z.string().max(40),
    category: z.string().max(120),
    date: z.string().max(40),
    status: z.string().max(60),
    tax_id: z.string().max(80),
    vendor: z.string().max(200),
  }),
  id: z.string().min(1),
  submitterName: z.string().min(1).max(160),
  vendorEmail: z.string().trim().pipe(z.email()),
});

export const agentRunRequestSchema = z.object({
  action: agentActionSchema,
  instruction: z.string().trim().max(500).optional(),
  invoiceId: z.string().min(1),
  invoiceSnapshot: invoiceSnapshotSchema,
});

export type AgentAction = z.infer<typeof agentActionSchema>;
export type AgentDocumentSnapshot = z.infer<typeof agentDocumentSnapshotSchema>;
export type InvoiceSnapshot = z.infer<typeof invoiceSnapshotSchema>;
export type AgentRunRequest = z.infer<typeof agentRunRequestSchema>;

export type AgentStreamEvent =
  | {
      readonly model: string;
      readonly runId: string;
      readonly timestamp: string;
      readonly type: "run_started";
    }
  | {
      readonly detail: string;
      readonly documentId?: string;
      readonly label: string;
      readonly status: "running" | "completed";
      readonly stepId: string;
      readonly timestamp: string;
      readonly type: "trace_step";
    }
  | {
      readonly model: string;
      readonly payload: FlagDiscrepancyPayload;
      readonly timestamp: string;
      readonly toolName: "flag_discrepancy";
      readonly type: "tool_result";
    }
  | {
      readonly model: string;
      readonly payload: ProposeFieldUpdatePayload;
      readonly timestamp: string;
      readonly toolName: "propose_field_update";
      readonly type: "tool_result";
    }
  | {
      readonly model: string;
      readonly payload: DraftFollowUpPayload;
      readonly timestamp: string;
      readonly toolName: "draft_follow_up";
      readonly type: "tool_result";
    }
  | {
      readonly model: string;
      readonly runId: string;
      readonly summary: string;
      readonly timestamp: string;
      readonly toolCount: number;
      readonly type: "run_completed";
    }
  | {
      readonly message: string;
      readonly timestamp: string;
      readonly type: "run_error";
    };

export interface AgentProviderInput {
  readonly config: AiRuntimeConfig;
  readonly request: AgentRunRequest;
  readonly runId: string;
  readonly signal?: AbortSignal;
}

export interface AgentProvider {
  readonly name: string;
  readonly run: (input: AgentProviderInput) => AsyncGenerator<AgentStreamEvent>;
}
