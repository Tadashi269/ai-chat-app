export const DEFAULT_MODEL = "openrouter/free";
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

// Free demo: every id must be openrouter/free or end in :free, so no message can be billed.
export const MODEL_CATALOG: CatalogModel[] = [
  {
    id: DEFAULT_MODEL,
    label: "Free models",
    hint: "",
    plan: "free",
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
