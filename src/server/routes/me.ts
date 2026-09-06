import { Hono } from "hono";
import { eq } from "drizzle-orm";
import type { AppVariables } from "@/server/auth-middleware";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { DEFAULT_MODEL, isModelAllowed } from "@/lib/models";
import { getUsageCount } from "@/lib/usage";
import { FREE_DAILY_LIMIT } from "@/lib/models";
import { billingConfigured } from "@/lib/stripe";

export const meRoutes = new Hono<{ Variables: AppVariables }>();

meRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const used = await getUsageCount(userId);
  return c.json({
    email: c.get("userEmail"),
    plan,
    defaultModel: c.get("defaultModel"),
    billingConfigured: billingConfigured(),
    googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
    usage: {
      used,
      limit: plan === "pro" ? null : FREE_DAILY_LIMIT,
    },
  });
});

meRoutes.patch("/", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const body = await c.req.json().catch(() => ({}));
  const defaultModel =
    typeof body.defaultModel === "string" ? body.defaultModel : null;
  if (!defaultModel) return c.json({ error: "defaultModel is required." }, 400);
  if (!isModelAllowed(defaultModel, plan)) {
    return c.json({ error: "That model is not on your plan." }, 403);
  }

  const db = getDb();
  await db
    .update(user)
    .set({ defaultModel, updatedAt: new Date() })
    .where(eq(user.id, userId));

  return c.json({ defaultModel: defaultModel || DEFAULT_MODEL });
});
