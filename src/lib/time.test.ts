import { describe, expect, it } from "vitest";
import { formatClockTime, nowIso } from "#/lib/time";

const ISO_TIMESTAMP_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;

describe("time helpers", () => {
  it("returns a valid ISO-8601 UTC timestamp from nowIso", () => {
    const timestamp = nowIso();
    expect(timestamp).toMatch(ISO_TIMESTAMP_REGEX);
    expect(Number.isNaN(Date.parse(timestamp))).toBe(false);
  });

  it("formats valid ISO strings as 24-hour HH:MM:SS clock time", () => {
    expect(
      formatClockTime("2026-12-19T14:05:09.000Z", { timeZone: "UTC" })
    ).toBe("14:05:09");
  });

  it("returns the raw input unchanged when given an invalid date string", () => {
    expect(formatClockTime("not-a-valid-timestamp")).toBe(
      "not-a-valid-timestamp"
    );
  });
});
