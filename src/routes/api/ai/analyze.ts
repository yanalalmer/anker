import { createFileRoute } from "@tanstack/react-router";
import { loadAiConfig } from "#/core/ai/config";
import { runAgentOrchestration } from "#/core/ai/orchestrator";
import {
  createSlidingWindowRateLimiter,
  DEFAULT_MAX_PAYLOAD_BYTES,
  extractClientKey,
  readBoundedJsonBody,
  verifyOptionalBearerToken,
} from "#/core/ai/security";
import { agentRunRequestSchema } from "#/core/ai/types";
import { nowIso } from "#/lib/time";

const analyzeRateLimiter = createSlidingWindowRateLimiter();

export const Route = createFileRoute("/api/ai/analyze")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!verifyOptionalBearerToken(request, process.env.AI_API_TOKEN)) {
          return Response.json(
            { error: "Unauthorized: invalid or missing API bearer token." },
            { status: 401 }
          );
        }

        const rateLimit = analyzeRateLimiter.check(extractClientKey(request));
        const rateLimitHeaders = {
          "X-RateLimit-Limit": String(rateLimit.limit),
          "X-RateLimit-Remaining": String(rateLimit.remaining),
        };

        if (!rateLimit.allowed) {
          return Response.json(
            {
              error: "Too many analysis requests. Please wait before retrying.",
              retryAfterSeconds: rateLimit.retryAfterSeconds,
            },
            {
              headers: {
                ...rateLimitHeaders,
                "Retry-After": String(rateLimit.retryAfterSeconds),
              },
              status: 429,
            }
          );
        }

        const boundedBody = await readBoundedJsonBody(
          request,
          DEFAULT_MAX_PAYLOAD_BYTES
        );
        if (!boundedBody.ok) {
          return Response.json(
            { error: boundedBody.error },
            { headers: rateLimitHeaders, status: boundedBody.status }
          );
        }

        const parsed = agentRunRequestSchema.safeParse(boundedBody.data);
        if (!parsed.success) {
          return Response.json(
            {
              error: "Invalid agent run request payload.",
              issues: parsed.error.issues,
            },
            { headers: rateLimitHeaders, status: 400 }
          );
        }

        let config: ReturnType<typeof loadAiConfig>;
        try {
          config = loadAiConfig();
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "Invalid server AI environment configuration.";
          return Response.json(
            { error: message },
            { headers: rateLimitHeaders, status: 500 }
          );
        }

        if (!config.configured) {
          return Response.json(
            {
              error:
                "OPENROUTER_API_KEY is not configured in .env.local on the server.",
            },
            { headers: rateLimitHeaders, status: 503 }
          );
        }

        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              for await (const event of runAgentOrchestration(
                parsed.data,
                config,
                undefined,
                request.signal
              )) {
                controller.enqueue(
                  encoder.encode(`${JSON.stringify(event)}\n`)
                );
              }
            } catch (error) {
              const message =
                error instanceof Error ? error.message : "Agent stream failed.";
              controller.enqueue(
                encoder.encode(
                  `${JSON.stringify({
                    message,
                    timestamp: nowIso(),
                    type: "run_error",
                  })}\n`
                )
              );
            } finally {
              controller.close();
            }
          },
        });

        return new Response(stream, {
          headers: {
            ...rateLimitHeaders,
            "Cache-Control": "no-cache, no-transform",
            "Content-Type": "application/x-ndjson; charset=utf-8",
            "X-Accel-Buffering": "no",
          },
          status: 200,
        });
      },
    },
  },
});
