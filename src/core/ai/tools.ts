import { toolDefinition } from "@tanstack/ai";
import { z } from "zod";
import type {
  DraftFollowUpPayload,
  FlagDiscrepancyPayload,
  ProposeFieldUpdatePayload,
} from "#/core/audit/schemas";
import {
  draftFollowUpSchema,
  flagDiscrepancySchema,
  proposeFieldUpdateSchema,
} from "#/core/audit/schemas";

export {
  type DiscrepancyField,
  type DiscrepancySeverity,
  type DraftFollowUpPayload,
  discrepancyFieldSchema,
  discrepancySeveritySchema,
  draftFollowUpSchema,
  type EditableProposalField,
  editableFieldSchema,
  type FlagDiscrepancyPayload,
  flagDiscrepancySchema,
  type ProposeFieldUpdatePayload,
  proposeFieldUpdateSchema,
} from "#/core/audit/schemas";

export const AGENT_TOOL_NAMES = [
  "flag_discrepancy",
  "propose_field_update",
  "draft_follow_up",
] as const;

export type AgentToolName = (typeof AGENT_TOOL_NAMES)[number];

export type ValidatedToolInvocation =
  | {
      readonly payload: FlagDiscrepancyPayload;
      readonly toolName: "flag_discrepancy";
    }
  | {
      readonly payload: ProposeFieldUpdatePayload;
      readonly toolName: "propose_field_update";
    }
  | {
      readonly payload: DraftFollowUpPayload;
      readonly toolName: "draft_follow_up";
    };

export type ToolValidationResult =
  | { readonly ok: true; readonly tool: ValidatedToolInvocation }
  | { readonly error: string; readonly ok: false };

export const flagDiscrepancyToolDef = toolDefinition({
  description:
    "Report a mismatch, missing compliance requirement, or policy rule violation. Every quote must be an exact verbatim substring of the referenced source document or policy clause.",
  inputSchema: flagDiscrepancySchema,
  name: "flag_discrepancy",
  outputSchema: z.object({
    discrepancyId: z.string(),
    recorded: z.boolean(),
  }),
});

export const proposeFieldUpdateToolDef = toolDefinition({
  description:
    "Propose a structured field update for human review. Never modifies finalized data automatically; the reviewer must explicitly Accept, Edit, or Reject.",
  inputSchema: proposeFieldUpdateSchema,
  name: "propose_field_update",
  outputSchema: z.object({
    proposalId: z.string(),
    queued: z.boolean(),
  }),
});

export const draftFollowUpToolDef = toolDefinition({
  description:
    "Draft a grounded clarification email requesting missing compliance information or justification for flagged discrepancies.",
  inputSchema: draftFollowUpSchema,
  name: "draft_follow_up",
  outputSchema: z.object({
    draftId: z.string(),
    drafted: z.boolean(),
  }),
});

function formatZodIssues(
  issues: readonly { readonly message: string; readonly path: PropertyKey[] }[]
): string {
  return issues
    .map((issue) => `${issue.path.map(String).join(".")}: ${issue.message}`)
    .join("; ");
}

export function validateToolInvocation(
  toolName: string,
  rawArgs: unknown
): ToolValidationResult {
  switch (toolName) {
    case "flag_discrepancy": {
      const parsed = flagDiscrepancySchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          error: `Invalid flag_discrepancy payload: ${formatZodIssues(parsed.error.issues)}`,
          ok: false,
        };
      }
      return {
        ok: true,
        tool: { payload: parsed.data, toolName: "flag_discrepancy" },
      };
    }
    case "propose_field_update": {
      const parsed = proposeFieldUpdateSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          error: `Invalid propose_field_update payload: ${formatZodIssues(parsed.error.issues)}`,
          ok: false,
        };
      }
      return {
        ok: true,
        tool: { payload: parsed.data, toolName: "propose_field_update" },
      };
    }
    case "draft_follow_up": {
      const parsed = draftFollowUpSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          error: `Invalid draft_follow_up payload: ${formatZodIssues(parsed.error.issues)}`,
          ok: false,
        };
      }
      return {
        ok: true,
        tool: { payload: parsed.data, toolName: "draft_follow_up" },
      };
    }
    default:
      return {
        error: `Unknown tool name: ${toolName}`,
        ok: false,
      };
  }
}
