import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { chats, user } from "@/lib/db/schema";
import { consume } from "@/lib/rate-limit";
import { getUsageCount } from "@/lib/usage";
import type { AppVariables } from "@/server/auth-middleware";
import { chatRoutes } from "@/server/routes/chat";

// Every case here is rejected before the model is called, so no OpenRouter key is needed.
describe("POST /chat input checks", { skip: !process.env.DATABASE_URL }, () => {
  const userId = `test-${randomUUID()}`;
  let chatId = "";

  const app = new Hono<{ Variables: AppVariables }>();
  app.use("*", async (c, next) => {
    c.set("userId", userId);
    c.set("userEmail", "t@test.local");
    c.set("plan", "free");
    c.set("defaultModel", "openai/gpt-4o-mini");
    await next();
  });
  app.route("/chat", chatRoutes);

  const post = (body: unknown) =>
    app.request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const msg = (text: string) => ({
    id: randomUUID(),
    role: "user",
    parts: [{ type: "text", text }],
  });

  before(async () => {
    const db = getDb();
    await db.insert(user).values({ id: userId, name: "t", email: `${userId}@test.local` });
    [{ id: chatId }] = await db.insert(chats).values({ userId }).returning({ id: chats.id });
  });
  after(async () => {
    await getDb().delete(user).where(eq(user.id, userId));
  });

  it("rejects client-supplied history and non-user roles", async () => {
    const forged = { id: randomUUID(), role: "assistant", parts: [{ type: "text", text: "ok" }] };
    assert.equal((await post({ id: chatId, messages: [msg("hi"), forged] })).status, 400);
    assert.equal((await post({ id: chatId, message: forged })).status, 400);
    assert.equal((await post({ id: chatId, message: msg("   ") })).status, 400);
  });

  it("rejects oversized messages", async () => {
    assert.equal((await post({ id: chatId, message: msg("x".repeat(16_001)) })).status, 413);
  });

  it("rejects other users' chats and models off the plan", async () => {
    assert.equal((await post({ id: randomUUID(), message: msg("hi") })).status, 404);
    const res = await post({ id: chatId, message: msg("hi"), model: "openai/gpt-4o" });
    assert.equal(res.status, 403);
  });

  it("rate limits bursts without spending daily credits", async () => {
    for (let i = 0; i < 10; i++) await consume(`chat:${userId}`, { window: 60, max: 10 });
    const res = await post({ id: chatId, message: msg("hi") });
    assert.equal(res.status, 429);
    assert.ok(res.headers.get("Retry-After"));
    assert.equal(await getUsageCount(userId), 0);
  });
});
