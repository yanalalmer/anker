import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "#/components/ui/badge";

describe("Badge semantic variants", () => {
  it("renders agentic workflow status variants in jsdom", () => {
    render(
      <div>
        <Badge variant="aiProposed">AI Proposed</Badge>
        <Badge variant="aiTrace">AI Trace</Badge>
        <Badge variant="humanVerified">Human Verified</Badge>
        <Badge variant="highSeverity">High Severity</Badge>
      </div>
    );

    expect(screen.getByText("AI Proposed")).toHaveClass("bg-ai-surface");
    expect(screen.getByText("AI Trace")).toHaveClass("bg-ai-trace-surface");
    expect(screen.getByText("Human Verified")).toHaveClass(
      "bg-verified-surface"
    );
    expect(screen.getByText("High Severity")).toHaveClass(
      "bg-severity-high-surface"
    );
  });
});
