import { describe, expect, it } from "vitest";
import { z } from "zod";
import { cn } from "#/lib/utils";

describe("cn", () => {
  it("merges Tailwind classes and resolves conflicts", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("ignores falsy values", () => {
    expect(cn("text-sm", false, null, undefined, "font-medium")).toBe(
      "text-sm font-medium"
    );
  });
});

describe("zod", () => {
  it("validates structured input", () => {
    const schema = z.object({
      name: z.string().min(1),
    });

    expect(schema.parse({ name: "fidacta" })).toEqual({ name: "fidacta" });
  });
});
