import type { PublicAiRuntimeInfo } from "./config";
import type { AgentRunRequest, AgentStreamEvent } from "./types";

export async function fetchAiRuntime(): Promise<PublicAiRuntimeInfo> {
  const response = await fetch("/api/ai/runtime", {
    headers: { Accept: "application/json" },
    method: "GET",
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch AI runtime info (${response.status})`);
  }

  return (await response.json()) as PublicAiRuntimeInfo;
}

export async function streamAgentAnalysis(
  request: AgentRunRequest,
  onEvent: (event: AgentStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch("/api/ai/analyze", {
    body: JSON.stringify(request),
    headers: {
      Accept: "application/x-ndjson",
      "Content-Type": "application/json",
    },
    method: "POST",
    signal,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      errorText || `Agent analysis request failed (${response.status})`
    );
  }

  if (!response.body) {
    throw new Error("Agent stream response did not include a readable body.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const emitCompleteLines = () => {
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (trimmed.length > 0) {
        onEvent(JSON.parse(trimmed) as AgentStreamEvent);
      }
    }
  };

  const pump = async (): Promise<void> => {
    const { done, value } = await reader.read();
    if (done) {
      return;
    }
    buffer += decoder.decode(value, { stream: true });
    emitCompleteLines();
    await pump();
  };

  await pump();

  const remainder = buffer.trim();
  if (remainder.length > 0) {
    onEvent(JSON.parse(remainder) as AgentStreamEvent);
  }
}
