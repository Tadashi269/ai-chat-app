import { createOpenRouter } from "@openrouter/ai-sdk-provider";

export const DEFAULT_MODEL =
  process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";

export function getOpenRouterApiKey(): string {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY is not set. Add a real key from https://openrouter.ai/keys to .env.local, then restart npm run dev.",
    );
  }

  if (
    apiKey.includes("...") ||
    apiKey === "sk-or-v1-..." ||
    apiKey.length < 20
  ) {
    throw new Error(
      "OPENROUTER_API_KEY looks like a placeholder. Replace it with a real key from https://openrouter.ai/keys in .env.local, then restart npm run dev.",
    );
  }

  return apiKey;
}

export function getOpenRouter() {
  return createOpenRouter({
    apiKey: getOpenRouterApiKey(),
    compatibility: "strict",
  });
}
