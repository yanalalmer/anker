import { describe, expect, it } from "vitest";
import {
  createSlidingWindowRateLimiter,
  extractClientKey,
  readBoundedJsonBody,
  verifyOptionalBearerToken,
} from "#/core/ai/security";

describe("createSlidingWindowRateLimiter & extractClientKey", () => {
  it("enforces sliding-window request limits, computes Retry-After, and resets cleanly", () => {
    const limiter = createSlidingWindowRateLimiter({
      maxRequests: 2,
      windowMs: 10_000,
    });

    expect(limiter.check("ip-1", 1000)).toEqual({
      allowed: true,
      limit: 2,
      remaining: 1,
      retryAfterSeconds: 0,
    });
    expect(limiter.check("ip-1", 2000)).toEqual({
      allowed: true,
      limit: 2,
      remaining: 0,
      retryAfterSeconds: 0,
    });
    expect(limiter.check("ip-1", 4000)).toEqual({
      allowed: false,
      limit: 2,
      remaining: 0,
      retryAfterSeconds: 7,
    });

    // After first timestamp expires outside the 10s window, request is allowed again
    expect(limiter.check("ip-1", 11_001).allowed).toBe(true);

    limiter.reset();
    expect(limiter.check("ip-1", 11_002).remaining).toBe(1);
  });

  it("extracts client keys from x-forwarded-for, x-real-ip, or falls back to local-client", () => {
    const forwardedReq = new Request("http://localhost/api/ai/analyze", {
      headers: { "x-forwarded-for": " 203.0.113.10 , 10.0.0.1 " },
    });
    expect(extractClientKey(forwardedReq)).toBe("203.0.113.10");

    const realIpReq = new Request("http://localhost/api/ai/analyze", {
      headers: { "x-real-ip": "198.51.100.7" },
    });
    expect(extractClientKey(realIpReq)).toBe("198.51.100.7");

    const localReq = new Request("http://localhost/api/ai/analyze");
    expect(extractClientKey(localReq)).toBe("local-client");
  });
});

describe("verifyOptionalBearerToken & readBoundedJsonBody", () => {
  it("verifies optional bearer tokens in constant time when configured", () => {
    const unauthReq = new Request("http://localhost/api/ai/analyze");
    expect(verifyOptionalBearerToken(unauthReq, undefined)).toBe(true);
    expect(verifyOptionalBearerToken(unauthReq, "   ")).toBe(true);
    expect(verifyOptionalBearerToken(unauthReq, "secret-token")).toBe(false);

    const wrongLenReq = new Request("http://localhost/api/ai/analyze", {
      headers: { authorization: "Bearer short" },
    });
    expect(verifyOptionalBearerToken(wrongLenReq, "secret-token")).toBe(false);

    const wrongValReq = new Request("http://localhost/api/ai/analyze", {
      headers: { authorization: "Bearer secret-tokex" },
    });
    expect(verifyOptionalBearerToken(wrongValReq, "secret-token")).toBe(false);

    const validReq = new Request("http://localhost/api/ai/analyze", {
      headers: { authorization: "Bearer secret-token" },
    });
    expect(verifyOptionalBearerToken(validReq, "secret-token")).toBe(true);
  });

  it("reads valid bounded JSON bodies and rejects missing, malformed, or oversized payloads", async () => {
    const validReq = new Request("http://localhost/api/ai/analyze", {
      body: JSON.stringify({ hello: "world" }),
      method: "POST",
    });
    expect(await readBoundedJsonBody(validReq, 1024)).toEqual({
      data: { hello: "world" },
      ok: true,
    });

    const emptyReq = new Request("http://localhost/api/ai/analyze", {
      method: "POST",
    });
    expect(await readBoundedJsonBody(emptyReq, 1024)).toEqual({
      error: "Request body is required.",
      ok: false,
      status: 400,
    });

    const badJsonReq = new Request("http://localhost/api/ai/analyze", {
      body: "{bad-json",
      method: "POST",
    });
    expect(await readBoundedJsonBody(badJsonReq, 1024)).toEqual({
      error: "Request body must be valid JSON.",
      ok: false,
      status: 400,
    });

    const declaredTooLarge = new Request("http://localhost/api/ai/analyze", {
      body: "{}",
      headers: { "content-length": "99999" },
      method: "POST",
    });
    expect(await readBoundedJsonBody(declaredTooLarge, 64)).toEqual({
      error: "Request payload exceeds the 64-byte limit.",
      ok: false,
      status: 413,
    });

    const streamedTooLarge = new Request("http://localhost/api/ai/analyze", {
      body: JSON.stringify({ oversized: "x".repeat(200) }),
      method: "POST",
    });
    expect(await readBoundedJsonBody(streamedTooLarge, 64)).toEqual({
      error: "Request payload exceeds the 64-byte limit.",
      ok: false,
      status: 413,
    });
  });
});
