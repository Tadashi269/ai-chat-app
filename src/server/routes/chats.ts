import { Hono } from "hono";
import { eq, desc, and, sql } from "drizzle-orm";
import { isUuid } from "@/lib/chat-store";
import { getDb } from "@/lib/db";
import { chats, messages } from "@/lib/db/schema";
import type { AppVariables } from "@/server/auth-middleware";
import { DEFAULT_MODEL, isModelAllowed } from "@/lib/models";
import type { UIMessage } from "ai";

export const chatsRoutes = new Hono<{ Variables: AppVariables }>();

chatsRoutes.use("/:id", async (c, next) => {
  if (!isUuid(c.req.param("id"))) return c.json({ error: "Chat not found" }, 404);
  await next();
});

chatsRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const q = c.req.query("q")?.replaceAll("\0", "").trim().toLowerCase();
  // shortcut: "show more" re-reads a longer list (500 max), switch to a cursor if people outgrow it.
  const limit = Math.min(Math.max(Math.trunc(Number(c.req.query("limit"))) || 50, 1), 500);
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
    .where(
      and(
        eq(chats.userId, userId),
        q ? sql`position(${q} in lower(${chats.title})) > 0` : undefined,
      ),
    )
    .orderBy(desc(chats.updatedAt))
    .limit(limit + 1);

  return c.json({ chats: rows.slice(0, limit), hasMore: rows.length > limit });
});

chatsRoutes.post("/", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const body = (await c.req.json().catch(() => null)) ?? {};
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
  const body = (await c.req.json().catch(() => null)) ?? {};
  const model = typeof body.model === "string" ? body.model : null;
  const title = typeof body.title === "string" ? body.title.replaceAll("\0", "").trim().slice(0, 60) : null;
  if (!model && !title) return c.json({ error: "Model or title is required." }, 400);
  if (model && !isModelAllowed(model, plan)) {
    return c.json(
      { error: "That model is not on your plan. Upgrade to Pro." },
      403,
    );
  }

  const db = getDb();
  const [chat] = await db
    .update(chats)
    .set({ ...(title && { title }), ...(model && { model, updatedAt: new Date() }) })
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
