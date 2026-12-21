import { z } from "zod";

const DEFAULT_MODEL = "openai/gpt-4o-mini";
const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_TEMPERATURE = 0.1;
const PLACEHOLDER_API_KEY = "your_openrouter_api_key_here";
const TRAILING_SLASHES_REGEX = /\/+$/u;

const httpUrlSchema = z
  .string()
  .trim()
  .pipe(z.url("OPENROUTER_BASE_URL must be a valid URL"))
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "OPENROUTER_BASE_URL must use http:// or https://"
  );

const aiEnvSchema = z.object({
  AI_TEMPERATURE: z.coerce
    .number()
    .finite()
    .min(0, "AI_TEMPERATURE must be >= 0")
    .max(2, "AI_TEMPERATURE must be <= 2")
    .default(DEFAULT_TEMPERATURE),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_BASE_URL: httpUrlSchema.default(DEFAULT_BASE_URL),
  OPENROUTER_MODEL: z
    .string()
    .trim()
    .min(1, "OPENROUTER_MODEL cannot be empty")
    .default(DEFAULT_MODEL),
});

export interface AiRuntimeConfig {
  readonly apiKey: string | null;
  readonly baseUrl: string;
  readonly configured: boolean;
  readonly model: string;
  readonly temperature: number;
}

export interface PublicAiRuntimeInfo {
  readonly baseUrlHost: string;
  readonly configured: boolean;
  readonly model: string;
}

function normalizeApiKey(rawKey: string | undefined): string | null {
  if (!rawKey) {
    return null;
  }
  const trimmed = rawKey.trim();
  if (trimmed.length === 0 || trimmed === PLACEHOLDER_API_KEY) {
    return null;
  }
  return trimmed;
}

function normalizeEnvValue(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

export function loadAiConfig(
  env: Record<string, string | undefined> = process.env
): AiRuntimeConfig {
  const parsed = aiEnvSchema.parse({
    AI_TEMPERATURE: normalizeEnvValue(env.AI_TEMPERATURE),
    OPENROUTER_API_KEY: normalizeEnvValue(env.OPENROUTER_API_KEY),
    OPENROUTER_BASE_URL: normalizeEnvValue(env.OPENROUTER_BASE_URL),
    OPENROUTER_MODEL: normalizeEnvValue(env.OPENROUTER_MODEL),
  });

  const apiKey = normalizeApiKey(parsed.OPENROUTER_API_KEY);

  return {
    apiKey,
    baseUrl: parsed.OPENROUTER_BASE_URL.replace(TRAILING_SLASHES_REGEX, ""),
    configured: apiKey !== null,
    model: parsed.OPENROUTER_MODEL,
    temperature: parsed.AI_TEMPERATURE,
  };
}

export function getPublicRuntimeInfo(
  config: AiRuntimeConfig
): PublicAiRuntimeInfo {
  const baseUrlHost = new URL(config.baseUrl).host;
  return {
    baseUrlHost,
    configured: config.configured,
    model: config.model,
  };
}
