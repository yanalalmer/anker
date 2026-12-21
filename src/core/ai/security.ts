import { timingSafeEqual } from "node:crypto";

export const DEFAULT_MAX_PAYLOAD_BYTES = 64 * 1024;
export const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 20;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 500;

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly limit: number;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

export interface RateLimiter {
  readonly check: (key: string, nowMs?: number) => RateLimitResult;
  readonly reset: () => void;
}

export function createSlidingWindowRateLimiter(options?: {
  readonly maxRequests?: number;
  readonly windowMs?: number;
}): RateLimiter {
  const maxRequests = options?.maxRequests ?? DEFAULT_RATE_LIMIT_MAX_REQUESTS;
  const windowMs = options?.windowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS;
  const buckets = new Map<string, number[]>();

  const pruneStaleBuckets = (cutoff: number) => {
    if (buckets.size <= MAX_TRACKED_KEYS) {
      return;
    }
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  };

  return {
    check: (key: string, nowMs = Date.now()): RateLimitResult => {
      const cutoff = nowMs - windowMs;
      pruneStaleBuckets(cutoff);

      const existing = buckets.get(key) ?? [];
      const active = existing.filter((ts) => ts > cutoff);

      if (active.length >= maxRequests) {
        const oldestActive = active[0] ?? nowMs;
        const retryAfterMs = Math.max(0, oldestActive + windowMs - nowMs);
        buckets.set(key, active);
        return {
          allowed: false,
          limit: maxRequests,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        };
      }

      const updated = [...active, nowMs];
      buckets.set(key, updated);
      return {
        allowed: true,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - updated.length),
        retryAfterSeconds: 0,
      };
    },
    reset: () => {
      buckets.clear();
    },
  };
}

export function extractClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const [firstHop] = forwarded.split(",");
    const trimmed = firstHop?.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }
  return "local-client";
}

export function verifyOptionalBearerToken(
  request: Request,
  expectedToken: string | undefined
): boolean {
  const trimmedExpected = expectedToken?.trim();
  if (!trimmedExpected) {
    return true;
  }

  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    return false;
  }

  const supplied = header.slice("Bearer ".length).trim();
  const expectedBuf = Buffer.from(trimmedExpected, "utf8");
  const suppliedBuf = Buffer.from(supplied, "utf8");

  if (expectedBuf.length !== suppliedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, suppliedBuf);
}

export type BoundedJsonResult =
  | { readonly data: unknown; readonly ok: true }
  | { readonly error: string; readonly ok: false; readonly status: 400 | 413 };

async function readStreamWithLimit(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  maxBytes: number
): Promise<
  | { readonly ok: true; readonly text: string }
  | { readonly error: string; readonly ok: false; readonly status: 413 }
> {
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  const pump = async (): Promise<
    | { readonly ok: true }
    | { readonly error: string; readonly ok: false; readonly status: 413 }
  > => {
    const { done, value } = await reader.read();
    if (done) {
      return { ok: true };
    }
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      return {
        error: `Request payload exceeds the ${maxBytes}-byte limit.`,
        ok: false,
        status: 413,
      };
    }
    chunks.push(value);
    return pump();
  };

  const result = await pump();
  if (!result.ok) {
    return result;
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, text: new TextDecoder().decode(combined) };
}

export async function readBoundedJsonBody(
  request: Request,
  maxBytes = DEFAULT_MAX_PAYLOAD_BYTES
): Promise<BoundedJsonResult> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return {
        error: `Request payload exceeds the ${maxBytes}-byte limit.`,
        ok: false,
        status: 413,
      };
    }
  }

  if (!request.body) {
    return {
      error: "Request body is required.",
      ok: false,
      status: 400,
    };
  }

  const readResult = await readStreamWithLimit(
    request.body.getReader(),
    maxBytes
  );
  if (!readResult.ok) {
    return readResult;
  }

  try {
    return {
      data: JSON.parse(readResult.text) as unknown,
      ok: true,
    };
  } catch {
    return {
      error: "Request body must be valid JSON.",
      ok: false,
      status: 400,
    };
  }
}
