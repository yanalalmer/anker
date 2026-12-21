import { chat, maxIterations } from "@tanstack/ai";
import { createOpenRouterText } from "@tanstack/ai-openrouter";
import { nowIso } from "#/lib/time";
import {
  draftFollowUpToolDef,
  flagDiscrepancyToolDef,
  proposeFieldUpdateToolDef,
  validateToolInvocation,
} from "./tools";
import type {
  AgentProvider,
  AgentProviderInput,
  AgentStreamEvent,
} from "./types";

type OpenRouterModelId = Parameters<typeof createOpenRouterText>[0];

function buildSystemPrompt(): string {
  return [
    "You are an embedded compliance review agent operating inside a human-in-the-loop invoice audit workbench.",
    "You NEVER mutate finalized records directly. You report findings solely through typed tool calls.",
    "Available tools: flag_discrepancy, propose_field_update, draft_follow_up.",
    "CRITICAL GROUNDING RULE: Every sourceQuote MUST be an EXACT verbatim substring copied directly from one of the provided documents or policy clauses WITHOUT wrapping it in extra quotation marks, and sourceDocumentId MUST match that document's id.",
    "STRICT ENUM RULES: When calling propose_field_update for field='status', proposedValue MUST be one of: pending_review, ready_for_approval, needs_clarification, approved, rejected. NEVER invent values like 'on_hold' — use 'needs_clarification'. When calling propose_field_update for field='category', proposedValue MUST be one of: Software & Subscriptions, Client Entertainment & Meals, Travel & Lodging, External Consulting, Hardware & Equipment.",
    "NO FALSE POSITIVES: Check invoice totals, vendor details, expense categories, EU VAT IDs, approval thresholds, and policy compliance clauses. Ignore pure letterhead ALL-CAPS casing differences (e.g. 'EuroCloud Telemetry S.L.' matches 'EUROCLOUD TELEMETRY S.L.'). NEVER call flag_discrepancy for checks that pass. If the invoice matches the source document and satisfies all policy clauses, call NO tools and return a concise one-sentence confirmation summary.",
    "If there are genuine discrepancies or missing compliance items, call flag_discrepancy first (avoiding duplicate findings for issues already in Existing Discrepancy IDs), then propose_field_update where structured field corrections apply.",
    "When asked to draft a follow-up or clarification email, call draft_follow_up referencing the exact discrepancy ids.",
    "Finish with a concise one-sentence summary of your review.",
  ].join("\n");
}

function buildActionLine(input: AgentProviderInput): string {
  const { request } = input;
  const { invoiceSnapshot } = request;

  if (request.action === "draft_followup") {
    const existingIds =
      invoiceSnapshot.existingDiscrepancyIds.join(", ") ||
      "identify them first";
    return `Action: Draft a grounded clarification email to ${invoiceSnapshot.vendorEmail} covering any missing compliance info or flagged discrepancies (${existingIds}).`;
  }
  if (request.action === "custom" && request.instruction) {
    return `Action: Follow this reviewer instruction carefully: "${request.instruction}".`;
  }
  return "Action: Perform a complete policy and source-document compliance check. Flag discrepancies and propose structured field updates where appropriate.";
}

function buildUserPrompt(input: AgentProviderInput): string {
  const { invoiceSnapshot } = input.request;

  const docsBlock = invoiceSnapshot.documents
    .map(
      (doc) =>
        `[${doc.kind.toUpperCase()} id="${doc.id}" title="${doc.title}"]\n${doc.content}\n[END ${doc.id}]`
    )
    .join("\n\n");

  return [
    `Invoice ID: ${invoiceSnapshot.id}`,
    `Submitted By: ${invoiceSnapshot.submitterName}`,
    `Vendor Contact Email: ${invoiceSnapshot.vendorEmail}`,
    `Current Form Fields (JSON): ${JSON.stringify(invoiceSnapshot.fields, null, 2)}`,
    `Existing Discrepancy IDs: ${JSON.stringify(invoiceSnapshot.existingDiscrepancyIds)}`,
    "",
    buildActionLine(input),
    "",
    "Source Documents & Policy Clauses:",
    docsBlock,
  ].join("\n");
}

function createServerTools(model: string, capturedEvents: AgentStreamEvent[]) {
  const flagDiscrepancyServerTool = flagDiscrepancyToolDef.server((args) => {
    const validated = validateToolInvocation("flag_discrepancy", args);
    if (validated.ok && validated.tool.toolName === "flag_discrepancy") {
      capturedEvents.push({
        model,
        payload: validated.tool.payload,
        timestamp: nowIso(),
        toolName: "flag_discrepancy",
        type: "tool_result",
      });
      return { discrepancyId: validated.tool.payload.id, recorded: true };
    }
    return { discrepancyId: args.id, recorded: false };
  });

  const proposeFieldUpdateServerTool = proposeFieldUpdateToolDef.server(
    (args) => {
      const validated = validateToolInvocation("propose_field_update", args);
      if (validated.ok && validated.tool.toolName === "propose_field_update") {
        capturedEvents.push({
          model,
          payload: validated.tool.payload,
          timestamp: nowIso(),
          toolName: "propose_field_update",
          type: "tool_result",
        });
        return { proposalId: validated.tool.payload.id, queued: true };
      }
      return { proposalId: args.id, queued: false };
    }
  );

  const draftFollowUpServerTool = draftFollowUpToolDef.server((args) => {
    const validated = validateToolInvocation("draft_follow_up", args);
    if (validated.ok && validated.tool.toolName === "draft_follow_up") {
      capturedEvents.push({
        model,
        payload: validated.tool.payload,
        timestamp: nowIso(),
        toolName: "draft_follow_up",
        type: "tool_result",
      });
      return { draftId: validated.tool.payload.id, drafted: true };
    }
    return { draftId: args.id, drafted: false };
  });

  return [
    flagDiscrepancyServerTool,
    proposeFieldUpdateServerTool,
    draftFollowUpServerTool,
  ] as const;
}

async function* flushCapturedEvents(
  capturedEvents: AgentStreamEvent[],
  state: { index: number }
): AsyncGenerator<AgentStreamEvent> {
  await Promise.resolve();
  while (state.index < capturedEvents.length) {
    const event = capturedEvents[state.index];
    state.index += 1;
    if (event) {
      yield event;
    }
  }
}

async function* consumeChatStream(
  stream: AsyncIterable<{
    readonly delta?: unknown;
    readonly message?: string;
    readonly type: string;
  }>,
  capturedEvents: AgentStreamEvent[]
): AsyncGenerator<
  AgentStreamEvent,
  { readonly failed: boolean; readonly summaryText: string }
> {
  const cursor = { index: 0 };
  let summaryText = "";

  for await (const chunk of stream) {
    yield* flushCapturedEvents(capturedEvents, cursor);
    if (
      chunk.type === "TEXT_MESSAGE_CONTENT" &&
      typeof chunk.delta === "string"
    ) {
      summaryText += chunk.delta;
    }
    if (chunk.type === "RUN_ERROR") {
      yield {
        message: chunk.message || "Model run failed.",
        timestamp: nowIso(),
        type: "run_error",
      };
      return { failed: true, summaryText };
    }
  }

  yield* flushCapturedEvents(capturedEvents, cursor);
  return { failed: false, summaryText };
}

/**
 * Provider-agnostic adapter boundary wrapping @tanstack/ai + @tanstack/ai-openrouter.
 * Swapping LLM vendors or pointing to a sovereign EU OpenAI-compatible gateway
 * requires changing only environment variables or this single module.
 */
export function createOpenRouterProvider(): AgentProvider {
  return {
    name: "openrouter",
    async *run(input: AgentProviderInput): AsyncGenerator<AgentStreamEvent> {
      const { config, request, runId, signal } = input;

      if (!config.apiKey) {
        yield {
          message: "OPENROUTER_API_KEY is not configured on the server.",
          timestamp: nowIso(),
          type: "run_error",
        };
        return;
      }

      yield {
        detail: `Model ${config.model} via ${new URL(config.baseUrl).host}`,
        label: "Connecting to inference endpoint",
        status: "completed",
        stepId: "step-connect",
        timestamp: nowIso(),
        type: "trace_step",
      };

      yield {
        detail: `Loaded ${request.invoiceSnapshot.documents.length} document(s) for ${request.invoiceId}.`,
        documentId: request.invoiceSnapshot.documents[0]?.id,
        label: "Inspecting source evidence & policy rules",
        status: "completed",
        stepId: "step-inspect",
        timestamp: nowIso(),
        type: "trace_step",
      };

      const capturedEvents: AgentStreamEvent[] = [];
      const tools = createServerTools(config.model, capturedEvents);

      const adapter = createOpenRouterText(
        config.model as OpenRouterModelId,
        config.apiKey,
        {
          appTitle: "Fidacta AI Invoice Compliance Workbench",
          serverURL: config.baseUrl,
        }
      );

      const abortController = new AbortController();
      if (signal) {
        signal.addEventListener("abort", () => abortController.abort(), {
          once: true,
        });
      }

      const stream = chat({
        abortController,
        adapter,
        agentLoopStrategy: maxIterations(5),
        messages: [{ content: buildUserPrompt(input), role: "user" }],
        modelOptions: {
          temperature: config.temperature,
        },
        systemPrompts: [buildSystemPrompt()],
        threadId: `${request.invoiceId}-${runId}`,
        tools,
      });

      const outcome = yield* consumeChatStream(stream, capturedEvents);
      if (outcome.failed) {
        return;
      }

      yield {
        detail: `Received ${capturedEvents.length} Zod-validated tool call(s).`,
        label: "Validated structured tool outputs",
        status: "completed",
        stepId: "step-tools-done",
        timestamp: nowIso(),
        type: "trace_step",
      };

      yield {
        model: config.model,
        runId,
        summary:
          outcome.summaryText.trim() ||
          `Completed review with ${capturedEvents.length} validated tool call(s).`,
        timestamp: nowIso(),
        toolCount: capturedEvents.length,
        type: "run_completed",
      };
    },
  };
}
