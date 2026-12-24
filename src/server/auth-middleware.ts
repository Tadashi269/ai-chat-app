import type { Context, Next } from "hono";
import { auth } from "@/lib/auth";
import { DEFAULT_MODEL } from "@/lib/models";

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

  c.set("userId", session.user.id);
  c.set("userEmail", session.user.email);
  c.set("plan", session.user.plan === "pro" ? "pro" : "free");
  c.set("defaultModel", session.user.defaultModel ?? DEFAULT_MODEL);
  await next();
}
