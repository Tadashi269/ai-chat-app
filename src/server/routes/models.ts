import { Hono } from "hono";
import type { AppVariables } from "@/server/auth-middleware";
import { modelsForPlan } from "@/lib/models";
import { getUsageCount } from "@/lib/usage";
import { FREE_DAILY_LIMIT } from "@/lib/models";

export const modelsRoutes = new Hono<{ Variables: AppVariables }>();

modelsRoutes.get("/", async (c) => {
  const plan = c.get("plan");
  const used = await getUsageCount(c.get("userId"));
  return c.json({
    plan,
    models: modelsForPlan(plan),
    catalogHint: plan === "free" ? "Upgrade to Pro for stronger models." : null,
    usage: {
      used,
      limit: plan === "pro" ? null : FREE_DAILY_LIMIT,
    },
  });
});
