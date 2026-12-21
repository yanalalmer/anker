import { randomUUID } from "node:crypto";
import { nowIso } from "#/lib/time";
import type { AiRuntimeConfig } from "./config";
import { createOpenRouterProvider } from "./provider";
import { validateToolInvocation } from "./tools";
import type { AgentProvider, AgentRunRequest, AgentStreamEvent } from "./types";

function createRunId(): string {
  return `run-${randomUUID()}`;
}

function buildValidatedToolEvent(
  event: Extract<AgentStreamEvent, { readonly type: "tool_result" }>,
  model: string
): AgentStreamEvent {
  const check = validateToolInvocation(event.toolName, event.payload);
  if (!check.ok) {
    return {
      message: `Rejected invalid tool call (${event.toolName}): ${check.error}`,
      timestamp: nowIso(),
      type: "run_error",
    };
  }

  if (check.tool.toolName === "flag_discrepancy") {
    return {
      model,
      payload: check.tool.payload,
      timestamp: event.timestamp,
      toolName: "flag_discrepancy",
      type: "tool_result",
    };
  }
  if (check.tool.toolName === "propose_field_update") {
    return {
      model,
      payload: check.tool.payload,
      timestamp: event.timestamp,
      toolName: "propose_field_update",
      type: "tool_result",
    };
  }
  return {
    model,
    payload: check.tool.payload,
    timestamp: event.timestamp,
    toolName: "draft_follow_up",
    type: "tool_result",
  };
}

/**
 * Coordinates live LLM provider execution, strict Zod re-validation of every
 * emitted tool payload, and model provenance tagging.
 */
export async function* runAgentOrchestration(
  request: AgentRunRequest,
  config: AiRuntimeConfig,
  provider: AgentProvider = createOpenRouterProvider(),
  signal?: AbortSignal
): AsyncGenerator<AgentStreamEvent> {
  const runId = createRunId();

  yield {
    model: config.model,
    runId,
    timestamp: nowIso(),
    type: "run_started",
  };

  try {
    for await (const event of provider.run({
      config,
      request,
      runId,
      signal,
    })) {
      if (event.type === "tool_result") {
        yield buildValidatedToolEvent(event, config.model);
        continue;
      }

      if (event.type === "run_completed") {
        yield {
          ...event,
          model: config.model,
        };
        continue;
      }

      yield event;
    }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unexpected error during agent orchestration.";
    yield {
      message,
      timestamp: nowIso(),
      type: "run_error",
    };
  }
}
