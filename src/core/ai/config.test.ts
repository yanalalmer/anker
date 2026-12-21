import { describe, expect, it } from "vitest";
import { getPublicRuntimeInfo, loadAiConfig } from "#/core/ai/config";

describe("loadAiConfig & getPublicRuntimeInfo", () => {
  it("applies safe defaults and treats missing or placeholder API keys as unconfigured", () => {
    const emptyConfig = loadAiConfig({});
    expect(emptyConfig).toEqual({
      apiKey: null,
      baseUrl: "https://openrouter.ai/api/v1",
      configured: false,
      model: "openai/gpt-4o-mini",
      temperature: 0.1,
    });

    const placeholderConfig = loadAiConfig({
      AI_TEMPERATURE: "   ",
      OPENROUTER_API_KEY: "  your_openrouter_api_key_here  ",
    });
    expect(placeholderConfig.configured).toBe(false);
    expect(placeholderConfig.apiKey).toBeNull();
  });

  it("normalizes trailing slashes, trims model/key, and exposes only non-secret public metadata", () => {
    const liveConfig = loadAiConfig({
      AI_TEMPERATURE: "0.2",
      OPENROUTER_API_KEY: "  sk-or-v1-secret-token  ",
      OPENROUTER_BASE_URL: "https://eu-gateway.fidacta.eu/v1///",
      OPENROUTER_MODEL: "  mistralai/mistral-large  ",
    });

    expect(liveConfig).toEqual({
      apiKey: "sk-or-v1-secret-token",
      baseUrl: "https://eu-gateway.fidacta.eu/v1",
      configured: true,
      model: "mistralai/mistral-large",
      temperature: 0.2,
    });

    const publicInfo = getPublicRuntimeInfo(liveConfig);
    expect(publicInfo).toEqual({
      baseUrlHost: "eu-gateway.fidacta.eu",
      configured: true,
      model: "mistralai/mistral-large",
    });
    expect("apiKey" in publicInfo).toBe(false);
  });

  it("rejects non-HTTP(S) URLs and out-of-range temperatures", () => {
    expect(() =>
      loadAiConfig({ OPENROUTER_BASE_URL: "ftp://invalid-scheme.eu/v1" })
    ).toThrow("OPENROUTER_BASE_URL must use http:// or https://");

    expect(() => loadAiConfig({ AI_TEMPERATURE: "3.5" })).toThrow(
      "AI_TEMPERATURE must be <= 2"
    );
  });
});
