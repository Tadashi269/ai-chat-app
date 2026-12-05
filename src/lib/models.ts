export const DEFAULT_MODEL = "openai/gpt-4o-mini";
export const FREE_DAILY_LIMIT = 20;
// Fair-use ceiling so one Pro account cannot run up an unbounded OpenRouter bill.
export const PRO_DAILY_LIMIT = 500;

export type Plan = "free" | "pro";

export type CatalogModel = {
  id: string;
  label: string;
  hint: string;
  plan: Plan;
};

export const MODEL_CATALOG: CatalogModel[] = [
  {
    id: "openai/gpt-4o-mini",
    label: "GPT-4o mini",
    hint: "Fast",
    plan: "free",
  },
  {
    id: "google/gemini-2.0-flash",
    label: "Gemini Flash",
    hint: "Fast",
    plan: "free",
  },
  {
    id: "openai/gpt-4o",
    label: "GPT-4o",
    hint: "Strong",
    plan: "pro",
  },
  {
    id: "anthropic/claude-sonnet-4",
    label: "Claude Sonnet",
    hint: "Strong",
    plan: "pro",
  },
];

export function dailyLimit(plan: Plan) {
  return plan === "pro" ? PRO_DAILY_LIMIT : FREE_DAILY_LIMIT;
}

export function getCatalogModel(id: string) {
  return MODEL_CATALOG.find((m) => m.id === id);
}

export function isModelAllowed(id: string, plan: Plan) {
  const model = getCatalogModel(id);
  if (!model) return false;
  if (model.plan === "free") return true;
  return plan === "pro";
}

export function modelsForPlan(plan: Plan) {
  return MODEL_CATALOG.filter((m) => m.plan === "free" || plan === "pro");
}
