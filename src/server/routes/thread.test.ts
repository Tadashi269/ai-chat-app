import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "@/lib/db";
import { chats, messages, user } from "@/lib/db/schema";
import { getUsageCount } from "@/lib/usage";
import type { AppVariables } from "@/server/auth-middleware";
import { chatRoutes, MODEL_TIMEOUT } from "@/server/routes/chat";
import { chatsRoutes } from "@/server/routes/chats";
import { meRoutes } from "@/server/routes/me";

let reply: string | null = "";
let silent = false;
let sent = "";
let calls = 0;

// Stands in for OpenRouter: one streamed reply per call.
const fakeFetch = async (_url: unknown, init?: RequestInit) => {
  calls++;
  sent = String(init?.body);
  const base = { id: "x", created: 1, model: "m", provider: "p" };
  if (silent) {
    const signal = init?.signal;
    const body = new ReadableStream({ start: (s) => signal?.addEventListener("abort", () => s.error(signal.reason)) });
    return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
  }
  if (reply === null) return Response.json({ error: { message: "bad", code: 400 } }, { status: 400 });
  const chunk = (delta: object, finish_reason: string | null, extra = {}) =>
    `data: ${JSON.stringify({ ...base, ...extra, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
  return new Response(
    chunk({ role: "assistant", content: reply }, null) + chunk({}, "stop", { usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 } }) + "data: [DONE]\n\n",
    { headers: { "Content-Type": "text/event-stream" } },
  );
};

describe("threads with a stubbed model", { skip: !process.env.DATABASE_URL }, () => {
  const owner = `test-${randomUUID()}`;
  const stranger = `test-${randomUUID()}`;
  const realFetch = globalThis.fetch;
  let userId = owner;
  let chatId = "";

  const app = new Hono<{ Variables: AppVariables }>();
  app.use("*", async (c, next) => {
    c.set("userId", userId);
    c.set("userEmail", "t@test.local");
    c.set("plan", "pro");
    c.set("defaultModel", "openrouter/free");
    await next();
  });
  app.route("/chat", chatRoutes);
  app.route("/chats", chatsRoutes);
  app.route("/me", meRoutes);

  const json = (method: string, path: string, body: unknown) =>
    app.request(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const say = async (id: string, text: string) => {
    const res = await json("POST", "/chat", {
      id: chatId,
      message: { id, role: "user", parts: [{ type: "text", text }] },
    });
    await res.text();
    return res.status;
  };
  const transcript = async () =>
    (
      await getDb()
        .select()
        .from(messages)
        .where(eq(messages.chatId, chatId))
        .orderBy(asc(messages.createdAt))
    ).map((m) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join(""));
  const title = async () =>
    (await getDb().select().from(chats).where(eq(chats.id, chatId)))[0].title;

  before(async () => {
    process.env.OPENROUTER_API_KEY = "sk-or-v1-test-key-that-is-long-enough";
    globalThis.fetch = fakeFetch as typeof fetch;
    for (const id of [owner, stranger]) {
      await getDb().insert(user).values({ id, name: "t", email: `${id}@test.local` });
    }
  });
  beforeEach(async () => {
    userId = owner;
    [{ id: chatId }] = await getDb().insert(chats).values({ userId }).returning({ id: chats.id });
  });
  after(async () => {
    globalThis.fetch = realFetch;
    for (const id of [owner, stranger]) await getDb().delete(user).where(eq(user.id, id));
  });

  it("saves the reply and titles the thread with one call to a free model", async () => {
    reply = "one";
    calls = 0;
    assert.equal(await say(randomUUID(), "first"), 200);
    assert.deepEqual(await transcript(), ["first", "one"]);
    assert.equal(await title(), "first");
    assert.equal(calls, 1);
    const { model, models } = JSON.parse(sent);
    assert.deepEqual([model, models], ["openrouter/free", undefined]);
  });

  it("editing a turn replaces it and everything after, but only once a reply lands", async () => {
    const [first, second] = [randomUUID(), randomUUID()];
    reply = "one";
    await say(first, "first");
    reply = "two";
    await say(second, "second");
    const used = await getUsageCount(owner);

    reply = null;
    await say(first, "edited");
    assert.deepEqual(await transcript(), ["first", "one", "second", "two"]);
    assert.equal(await getUsageCount(owner), used, "a failed retry is refunded");

    reply = "three";
    await say(second, "second");
    assert.deepEqual(await transcript(), ["first", "one", "second", "three"]);

    await say(first, "edited");
    assert.deepEqual(await transcript(), ["edited", "three"]);
  });

  it("gives up on a silent model and refunds the message", async () => {
    const used = await getUsageCount(owner);
    const { firstChunkMs } = MODEL_TIMEOUT;
    MODEL_TIMEOUT.firstChunkMs = 50;
    silent = true;
    try {
      await say(randomUUID(), "hello?");
    } finally {
      silent = false;
      MODEL_TIMEOUT.firstChunkMs = firstChunkMs;
    }
    assert.deepEqual(await transcript(), ["hello?"]);
    assert.equal(await getUsageCount(owner), used);
  });

  it("caps the history sent to the model and records token use", async () => {
    reply = "y".repeat(16_000);
    for (let i = 0; i < 4; i++) await getDb().insert(messages).values(
      [`q${i}`, `a${i}`].map((id) => ({
        id: `${id}-${randomUUID()}`,
        chatId,
        role: "user" as const,
        parts: [{ type: "text" as const, text: "x".repeat(16_000) }],
      })),
    );
    await say(randomUUID(), "newest");
    assert.ok(sent.length < 120_000, `sent ${sent.length}`);
    assert.ok(sent.length > 60_000);
    assert.ok(sent.includes("newest"));
    const saved = await getDb().select().from(messages).where(eq(messages.chatId, chatId));
    assert.equal(saved.find((m) => m.role === "assistant")?.outputTokens, 7);
  });

  it("renames, searches literally and pages only the owner's threads", async () => {
    assert.equal((await json("PATCH", `/chats/${chatId}`, { title: "100%_Done" })).status, 200);
    const find = async (query: string) => (await app.request(`/chats?${query}`)).json();
    assert.equal((await find("q=%25_done")).chats.length, 1);
    assert.equal((await find("q=1%25d")).chats.length, 0);
    const page = await find("limit=1");
    assert.equal(page.chats.length, 1);
    assert.equal(page.hasMore, true);

    userId = stranger;
    assert.equal((await json("PATCH", `/chats/${chatId}`, { title: "mine" })).status, 404);
    assert.equal((await find("q=done")).chats.length, 0);
  });

  it("pages tied timestamps without repeating or skipping messages or threads", async () => {
    const createdAt = new Date();
    const rows = Array.from({ length: 55 }, () => ({
      id: randomUUID(), chatId, createdAt, role: "user" as const,
      parts: [{ type: "text" as const, text: "example" }],
    }));
    await getDb().insert(messages).values(rows);
    const path = `/chats/${chatId}`;
    const latest = await (await app.request(`${path}?cursor=`)).json();
    const olderUrl = `${path}?cursor=${encodeURIComponent(latest.nextCursor)}`;
    const older = await (await app.request(olderUrl)).json();
    assert.equal(latest.messages.length, 50);
    assert.equal(older.messages.length, 5);
    assert.equal(older.nextCursor, null);
    const full = await (await app.request(path)).json();
    assert.deepEqual([...older.messages, ...latest.messages], full.messages);
    assert.equal((await app.request(`${path}?cursor=invalid`)).status, 400);

    const title = randomUUID();
    await getDb().insert(chats).values(
      rows.slice(0, 3).map(() => ({ userId, title, updatedAt: createdAt })),
    );
    const search = `/chats?q=${title}&limit=2`;
    const first = await (await app.request(search)).json();
    const second = await (await app.request(
      `${search}&cursor=${encodeURIComponent(first.nextCursor)}`,
    )).json();
    assert.equal(first.chats.length, 2);
    assert.equal(second.chats.length, 1);
    assert.equal(second.nextCursor, null);
    const ids = [...first.chats, ...second.chats].map((chat) => chat.id);
    assert.equal(new Set(ids).size, 3);
    userId = stranger;
    assert.equal((await app.request(olderUrl)).status, 404);
  });

  it("exports only the owner's messages", async () => {
    reply = "secret";
    await say(randomUUID(), "hello");
    const mine = await (await app.request("/me/export")).json();
    const thread = mine.chats.find((c: { id: string }) => c.id === chatId);
    assert.equal(thread.messages.length, 2);
    userId = stranger;
    assert.deepEqual((await (await app.request("/me/export")).json()).chats, []);
  });
});
