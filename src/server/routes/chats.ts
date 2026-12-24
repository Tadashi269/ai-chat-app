import { Hono } from "hono";
import { eq, and } from "drizzle-orm";
import { getChatForUser, isUuid, listChatsForUser, parseCursor, PAGE_SIZE } from "@/lib/chat-store";
import { getDb } from "@/lib/db";
import { chats } from "@/lib/db/schema";
import type { AppVariables } from "@/server/auth-middleware";
import { DEFAULT_MODEL, isModelAllowed } from "@/lib/models";

export const chatsRoutes = new Hono<{ Variables: AppVariables }>();

chatsRoutes.use("/:id", async (c, next) => {
  if (!isUuid(c.req.param("id"))) return c.json({ error: "Chat not found" }, 404);
  await next();
});

chatsRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const q = c.req.query("q")?.replaceAll("\0", "").trim().toLowerCase();
  const cursor = parseCursor(c.req.query("cursor"), true);
  if (cursor === false) return c.json({ error: "Invalid cursor" }, 400);
  const limit = Math.min(Math.max(Math.trunc(Number(c.req.query("limit"))) || PAGE_SIZE, 1), 500);
  return c.json(await listChatsForUser(userId, { q, cursor, limit }));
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
      { error: "That model is not available on your plan." },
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
      { error: "That model is not available on your plan." },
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
  const cursor = parseCursor(c.req.query("cursor"));
  if (cursor === false) return c.json({ error: "Invalid cursor" }, 400);
  const data = await getChatForUser(c.req.param("id"), c.get("userId"), cursor);
  if (!data) return c.json({ error: "Chat not found" }, 404);
  return c.json(data);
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
