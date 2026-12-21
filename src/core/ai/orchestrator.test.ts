import { describe, expect, it } from "vitest";
import type { AiRuntimeConfig } from "#/core/ai/config";
import { runAgentOrchestration } from "#/core/ai/orchestrator";
import { createOpenRouterProvider } from "#/core/ai/provider";
import type {
  AgentProvider,
  AgentRunRequest,
  AgentStreamEvent,
} from "#/core/ai/types";

const SAMPLE_CONFIG: AiRuntimeConfig = {
  apiKey: "sk-or-test-key",
  baseUrl: "https://openrouter.ai/api/v1",
  configured: true,
  model: "openai/gpt-4o-mini",
  temperature: 0.1,
};

const SAMPLE_REQUEST: AgentRunRequest = {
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
};

async function collectEvents(
  generator: AsyncGenerator<AgentStreamEvent>
): Promise<AgentStreamEvent[]> {
  const events: AgentStreamEvent[] = [];
  for await (const event of generator) {
    events.push(event);
  }
  return events;
}

describe("runAgentOrchestration", () => {
  it("streams run_started, trace_step, Zod-revalidated tool_result events, and run_completed with model attribution", async () => {
    const mockProvider: AgentProvider = {
      name: "mock",
      async *run({ runId }) {
        await Promise.resolve();
        yield {
          detail: "Inspecting invoice",
          label: "Inspect",
          status: "completed",
          stepId: "step-1",
          timestamp: "2026-12-21T09:25:00.000Z",
          type: "trace_step",
        };
        yield {
          model: "untrusted-model-tag",
          payload: {
            explanation: "Receipt TTC is €648.50",
            field: "amount",
            id: "disc-1",
            severity: "high",
            sourceDocumentId: "doc-148-receipt",
            sourceQuote: "Total TTC: €648.50",
            title: "Total mismatch",
          },
          timestamp: "2026-12-21T09:25:01.000Z",
          toolName: "flag_discrepancy",
          type: "tool_result",
        };
        yield {
          model: "untrusted-model-tag",
          payload: {
            currentValue: "412.00",
            field: "amount",
            id: "prop-1",
            proposedValue: "648.50",
            reason: "Match receipt TTC",
            sourceDocumentId: "doc-148-receipt",
            sourceQuote: "Total TTC: €648.50",
          },
          timestamp: "2026-12-21T09:25:02.000Z",
          toolName: "propose_field_update",
          type: "tool_result",
        };
        yield {
          model: "untrusted-model-tag",
          payload: {
            body: "Please clarify receipt total.",
            id: "draft-1",
            recipient: "marc.delacroix@fidacta-demo.eu",
            referencedIssues: ["disc-1"],
            subject: "Clarification for INV-2026-0148",
          },
          timestamp: "2026-12-21T09:25:03.000Z",
          toolName: "draft_follow_up",
          type: "tool_result",
        };
        yield {
          model: "untrusted-model-tag",
          runId,
          summary: "Flagged 1 discrepancy and proposed 1 update.",
          timestamp: "2026-12-21T09:25:04.000Z",
          toolCount: 3,
          type: "run_completed",
        };
      },
    };

    const events = await collectEvents(
      runAgentOrchestration(SAMPLE_REQUEST, SAMPLE_CONFIG, mockProvider)
    );

    expect(events).toHaveLength(6);
    expect(events[0]?.type).toBe("run_started");
    expect(events[1]?.type).toBe("trace_step");

    const toolEvents = events.filter(
      (
        event
      ): event is Extract<AgentStreamEvent, { readonly type: "tool_result" }> =>
        event.type === "tool_result"
    );
    expect(toolEvents).toHaveLength(3);
    for (const toolEvent of toolEvents) {
      expect(toolEvent.model).toBe("openai/gpt-4o-mini");
    }

    expect(events[5]).toMatchObject({
      model: "openai/gpt-4o-mini",
      summary: "Flagged 1 discrepancy and proposed 1 update.",
      toolCount: 3,
      type: "run_completed",
    });
  });

  it("converts malformed tool payloads emitted by a provider into run_error events", async () => {
    const faultyProvider: AgentProvider = {
      name: "faulty",
      async *run() {
        await Promise.resolve();
        yield {
          model: "openai/gpt-4o-mini",
          payload: {
            explanation: "",
            field: "amount",
            id: "disc-bad",
            severity: "high",
            sourceDocumentId: "doc-148-receipt",
            sourceQuote: "",
            title: "",
          },
          timestamp: "2026-12-21T09:25:00.000Z",
          toolName: "flag_discrepancy",
          type: "tool_result",
        };
      },
    };

    const events = await collectEvents(
      runAgentOrchestration(SAMPLE_REQUEST, SAMPLE_CONFIG, faultyProvider)
    );

    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({
      type: "run_error",
    });
  });

  it("catches unexpected provider exceptions and missing OpenRouter API keys cleanly", async () => {
    const throwingProvider: AgentProvider = {
      name: "throwing",
      async *run() {
        await Promise.resolve();
        yield* [];
        throw new Error("Upstream gateway timeout");
      },
    };

    const errorEvents = await collectEvents(
      runAgentOrchestration(SAMPLE_REQUEST, SAMPLE_CONFIG, throwingProvider)
    );
    expect(errorEvents.at(-1)).toMatchObject({
      message: "Upstream gateway timeout",
      type: "run_error",
    });

    const unconfiguredEvents = await collectEvents(
      runAgentOrchestration(
        SAMPLE_REQUEST,
        { ...SAMPLE_CONFIG, apiKey: null, configured: false },
        createOpenRouterProvider()
      )
    );
    expect(unconfiguredEvents.at(-1)).toMatchObject({
      message: "OPENROUTER_API_KEY is not configured on the server.",
      type: "run_error",
    });
  });
});
