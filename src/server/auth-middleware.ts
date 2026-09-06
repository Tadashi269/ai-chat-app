import type { Context, Next } from "hono";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { DEFAULT_MODEL } from "@/lib/models";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";

export type AppVariables = {
  userId: string;
  userEmail: string;
  plan: "free" | "pro";
  defaultModel: string;
};

export async function sessionMiddleware(c: Context, next: Next) {
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!session) {
    return c.json({ error: "Sign in required." }, 401);
  }

  const db = getDb();
  const [row] = await db
    .select({
      plan: user.plan,
      defaultModel: user.defaultModel,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  const plan = row?.plan === "pro" ? "pro" : "free";

  c.set("userId", session.user.id);
  c.set("userEmail", session.user.email);
  c.set("plan", plan);
  c.set("defaultModel", row?.defaultModel ?? DEFAULT_MODEL);
  await next();
}
