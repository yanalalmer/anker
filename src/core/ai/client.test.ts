import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAiRuntime, streamAgentAnalysis } from "#/core/ai/client";
import type { AgentRunRequest, AgentStreamEvent } from "#/core/ai/types";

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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("fetchAiRuntime & streamAgentAnalysis", () => {
  it("fetches runtime metadata and throws descriptive errors on HTTP failure", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({
          baseUrlHost: "openrouter.ai",
          configured: true,
          model: "openai/gpt-4o-mini",
        })
      )
      .mockResolvedValueOnce(new Response("Server error", { status: 500 }));

    const info = await fetchAiRuntime();
    expect(info).toEqual({
      baseUrlHost: "openrouter.ai",
      configured: true,
      model: "openai/gpt-4o-mini",
    });

    await expect(fetchAiRuntime()).rejects.toThrow(
      "Failed to fetch AI runtime info (500)"
    );
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("parses chunk-split NDJSON stream lines and surfaces non-OK errors cleanly", async () => {
    const encoder = new TextEncoder();
    const eventOne: AgentStreamEvent = {
      model: "openai/gpt-4o-mini",
      runId: "run-1",
      timestamp: "2026-12-21T09:30:00.000Z",
      type: "run_started",
    };
    const eventTwo: AgentStreamEvent = {
      model: "openai/gpt-4o-mini",
      runId: "run-1",
      summary: "Done",
      timestamp: "2026-12-21T09:30:01.000Z",
      toolCount: 0,
      type: "run_completed",
    };

    const rawNdjson = `${JSON.stringify(eventOne)}\n${JSON.stringify(eventTwo)}`;
    const midpoint = Math.floor(rawNdjson.length / 2);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(rawNdjson.slice(0, midpoint)));
        controller.enqueue(encoder.encode(rawNdjson.slice(midpoint)));
        controller.close();
      },
    });

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(stream, {
          headers: { "Content-Type": "application/x-ndjson" },
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response("Rate limit exceeded", { status: 429 })
      );

    const received: AgentStreamEvent[] = [];
    await streamAgentAnalysis(SAMPLE_REQUEST, (event) => {
      received.push(event);
    });

    expect(received).toEqual([eventOne, eventTwo]);

    await expect(
      streamAgentAnalysis(SAMPLE_REQUEST, () => undefined)
    ).rejects.toThrow("Rate limit exceeded");
  });
});
