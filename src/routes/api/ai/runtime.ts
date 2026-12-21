import { createFileRoute } from "@tanstack/react-router";
import { getPublicRuntimeInfo, loadAiConfig } from "#/core/ai/config";

export const Route = createFileRoute("/api/ai/runtime")({
  server: {
    handlers: {
      GET: () => {
        try {
          const config = loadAiConfig();
          return Response.json(getPublicRuntimeInfo(config), {
            headers: { "Cache-Control": "no-store" },
          });
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "Invalid server AI configuration.";
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
