import { Hono } from "hono";
import { eq, desc, and } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { chats, messages } from "@/lib/db/schema";
import type { AppVariables } from "@/lib/session";
import { DEFAULT_MODEL } from "@/lib/openrouter";
import type { UIMessage } from "ai";

export const chatsRoutes = new Hono<{ Variables: AppVariables }>();

chatsRoutes.get("/", async (c) => {
  const sessionId = c.get("sessionId");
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
    .where(eq(chats.sessionId, sessionId))
    .orderBy(desc(chats.updatedAt));

  return c.json({ chats: rows });
});

chatsRoutes.post("/", async (c) => {
  const sessionId = c.get("sessionId");
  const body = await c.req.json().catch(() => ({}));
  const model =
    typeof body.model === "string" && body.model.length > 0
      ? body.model
      : DEFAULT_MODEL;

  const db = getDb();
  const [chat] = await db
    .insert(chats)
    .values({ sessionId, model, title: "New chat" })
    .returning();

  return c.json({ chat }, 201);
});

chatsRoutes.get("/:id", async (c) => {
  const sessionId = c.get("sessionId");
  const id = c.req.param("id");
  const db = getDb();

  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, id), eq(chats.sessionId, sessionId)))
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
  const sessionId = c.get("sessionId");
  const id = c.req.param("id");
  const db = getDb();

  const deleted = await db
    .delete(chats)
    .where(and(eq(chats.id, id), eq(chats.sessionId, sessionId)))
    .returning({ id: chats.id });

  if (deleted.length === 0) return c.json({ error: "Chat not found" }, 404);
  return c.json({ ok: true });
});
