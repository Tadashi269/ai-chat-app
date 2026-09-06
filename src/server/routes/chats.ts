import { Hono } from "hono";
import { eq, desc, and } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { chats, messages } from "@/lib/db/schema";
import type { AppVariables } from "@/server/auth-middleware";
import { DEFAULT_MODEL, isModelAllowed } from "@/lib/models";
import type { UIMessage } from "ai";

export const chatsRoutes = new Hono<{ Variables: AppVariables }>();

chatsRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const db = getDb();

  const rows = await db
    .select({
      id: chats.id,
      title: chats.title,
      model: chats.model,
      createdAt: chats.createdAt,
      updatedAt: chats.updatedAt,
    })
    .from(chats)
    .where(eq(chats.userId, userId))
    .orderBy(desc(chats.updatedAt));

  return c.json({ chats: rows });
});

chatsRoutes.post("/", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const body = await c.req.json().catch(() => ({}));
  const requested =
    typeof body.model === "string" && body.model.length > 0
      ? body.model
      : (c.get("defaultModel") || DEFAULT_MODEL);

  if (!isModelAllowed(requested, plan)) {
    return c.json(
      { error: "That model is not on your plan. Upgrade to Pro, or pick a Free model." },
      403,
    );
  }

  const db = getDb();
  const [chat] = await db
    .insert(chats)
    .values({ userId, model: requested, title: "New chat" })
    .returning();

  return c.json({ chat }, 201);
});

chatsRoutes.patch("/:id", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const model = typeof body.model === "string" ? body.model : null;
  if (!model) return c.json({ error: "Model is required." }, 400);
  if (!isModelAllowed(model, plan)) {
    return c.json(
      { error: "That model is not on your plan. Upgrade to Pro." },
      403,
    );
  }

  const db = getDb();
  const [chat] = await db
    .update(chats)
    .set({ model, updatedAt: new Date() })
    .where(and(eq(chats.id, id), eq(chats.userId, userId)))
    .returning();

  if (!chat) return c.json({ error: "Chat not found" }, 404);
  return c.json({ chat });
});

chatsRoutes.get("/:id", async (c) => {
  const userId = c.get("userId");
  const id = c.req.param("id");
  const db = getDb();

  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, id), eq(chats.userId, userId)))
    .limit(1);

  if (!chat) return c.json({ error: "Chat not found" }, 404);

  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.chatId, id))
    .orderBy(messages.createdAt);

  const uiMessages: UIMessage[] = rows.map((m) => ({
    id: m.id,
    role: m.role,
    parts: m.parts,
  }));

  return c.json({ chat, messages: uiMessages });
});

chatsRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId");
  const id = c.req.param("id");
  const db = getDb();

  const deleted = await db
    .delete(chats)
    .where(and(eq(chats.id, id), eq(chats.userId, userId)))
    .returning({ id: chats.id });

  if (deleted.length === 0) return c.json({ error: "Chat not found" }, 404);
  return c.json({ ok: true });
});
