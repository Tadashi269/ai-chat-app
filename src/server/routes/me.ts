import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import type { AppVariables } from "@/server/auth-middleware";
import { getDb } from "@/lib/db";
import { account, chats, messages, user } from "@/lib/db/schema";
import { DEFAULT_MODEL, isModelAllowed } from "@/lib/models";
import { getUsageCount } from "@/lib/usage";
import { dailyLimit } from "@/lib/models";
import { billingConfigured } from "@/lib/stripe";

export const meRoutes = new Hono<{ Variables: AppVariables }>();

meRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const used = await getUsageCount(userId);
  const [credential] = await getDb()
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .limit(1);
  return c.json({
    hasPassword: Boolean(credential),
    emailConfigured: Boolean(process.env.RESEND_API_KEY),
    email: c.get("userEmail"),
    plan,
    defaultModel: c.get("defaultModel"),
    billingConfigured: billingConfigured(),
    googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
    usage: {
      used,
      limit: dailyLimit(plan),
    },
  });
});

meRoutes.get("/export", async (c) => {
  const userId = c.get("userId");
  const db = getDb();
  const threads = await db
    .select({ id: chats.id, title: chats.title, model: chats.model, createdAt: chats.createdAt })
    .from(chats)
    .where(eq(chats.userId, userId))
    .orderBy(asc(chats.createdAt));
  const rows = await db
    .select({
      chatId: messages.chatId,
      role: messages.role,
      parts: messages.parts,
      model: messages.model,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .innerJoin(chats, eq(messages.chatId, chats.id))
    .where(eq(chats.userId, userId))
    .orderBy(asc(messages.createdAt));

  const byChat = Map.groupBy(rows, (row) => row.chatId);
  c.header("Content-Disposition", 'attachment; filename="orbit-export.json"');
  return c.json({
    email: c.get("userEmail"),
    exportedAt: new Date(),
    chats: threads.map((chat) => ({ ...chat, messages: byChat.get(chat.id) ?? [] })),
  });
});

meRoutes.patch("/", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const body = (await c.req.json().catch(() => null)) ?? {};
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
