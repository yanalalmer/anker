import { describe, expect, it, vi } from "vitest";
import type { AiRuntimeConfig } from "#/core/ai/config";
import type { AgentRunRequest, AgentStreamEvent } from "#/core/ai/types";

const chatMock = vi.fn();
const createOpenRouterTextMock = vi.fn((..._args: unknown[]) => ({
  provider: "openrouter-stub",
}));

vi.mock("@tanstack/ai", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/ai")>("@tanstack/ai");
  return {
    ...actual,
    chat: (...args: unknown[]) => chatMock(...args),
  };
});

vi.mock("@tanstack/ai-openrouter", () => ({
  createOpenRouterText: (...args: unknown[]) =>
    createOpenRouterTextMock(...args),
}));

const LIVE_CONFIG: AiRuntimeConfig = {
  apiKey: "sk-or-live-key",
  baseUrl: "https://openrouter.ai/api/v1",
  configured: true,
  model: "openai/gpt-4o-mini",
  temperature: 0.1,
};

const BASE_REQUEST: AgentRunRequest = {
  action: "draft_followup",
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
    existingDiscrepancyIds: ["disc-1"],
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

describe("createOpenRouterProvider", () => {
  it("executes server tools, streams text summary, and emits trace & completion events", async () => {
    const { createOpenRouterProvider } = await import("#/core/ai/provider");

    chatMock.mockImplementationOnce(
      ({
        tools,
      }: {
        readonly tools: readonly {
          readonly execute: (args: unknown) => unknown;
          readonly name: string;
        }[];
      }) =>
        (async function* () {
          await Promise.resolve();
          const flagTool = tools.find(
            (tool) => tool.name === "flag_discrepancy"
          );
          const proposeTool = tools.find(
            (tool) => tool.name === "propose_field_update"
          );
          const draftTool = tools.find(
            (tool) => tool.name === "draft_follow_up"
          );

          await flagTool?.execute({
            explanation: "Mismatch",
            field: "amount",
            id: "disc-1",
            severity: "high",
            sourceDocumentId: "doc-148-receipt",
            sourceQuote: "Total TTC: €648.50",
            title: "Amount mismatch",
          });
          await proposeTool?.execute({
            currentValue: "412.00",
            field: "amount",
            id: "prop-1",
            proposedValue: "648.50",
            reason: "Match TTC",
            sourceDocumentId: "doc-148-receipt",
            sourceQuote: "Total TTC: €648.50",
          });
          await draftTool?.execute({
            body: "Please confirm receipt.",
            id: "draft-1",
            recipient: "marc.delacroix@fidacta-demo.eu",
            referencedIssues: ["disc-1"],
            subject: "Clarification",
          });
          yield { delta: "Review ", type: "TEXT_MESSAGE_CONTENT" };
          yield { delta: "complete.", type: "TEXT_MESSAGE_CONTENT" };
        })()
    );

    const provider = createOpenRouterProvider();
    const abortController = new AbortController();
    const events: AgentStreamEvent[] = [];

    for await (const event of provider.run({
      config: LIVE_CONFIG,
      request: BASE_REQUEST,
      runId: "run-123",
      signal: abortController.signal,
    })) {
      events.push(event);
    }

    abortController.abort();

    expect(createOpenRouterTextMock).toHaveBeenCalledOnce();
    expect(events.filter((event) => event.type === "tool_result")).toHaveLength(
      3
    );
    expect(events.at(-1)).toMatchObject({
      runId: "run-123",
      summary: "Review complete.",
      toolCount: 3,
      type: "run_completed",
    });
  });

  it("handles custom instructions and surfaces RUN_ERROR chunks cleanly", async () => {
    const { createOpenRouterProvider } = await import("#/core/ai/provider");

    chatMock.mockImplementationOnce(() =>
      (async function* () {
        await Promise.resolve();
        yield { message: "Rate limit from upstream", type: "RUN_ERROR" };
      })()
    );

    const provider = createOpenRouterProvider();
    const events: AgentStreamEvent[] = [];

    for await (const event of provider.run({
      config: LIVE_CONFIG,
      request: {
        ...BASE_REQUEST,
        action: "custom",
        instruction: "Re-check French TVA rules",
      },
      runId: "run-err",
    })) {
      events.push(event);
    }

    expect(events.at(-1)).toMatchObject({
      message: "Rate limit from upstream",
      type: "run_error",
    });
  });
});
