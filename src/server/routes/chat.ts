import { Hono } from "hono";
import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { z } from "zod";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  streamText,
  toUIMessageStream,
  type LanguageModelUsage,
  type UIMessage,
} from "ai";
import { getDb } from "@/lib/db";
import { chats, messages } from "@/lib/db/schema";
import type { AppVariables } from "@/server/auth-middleware";
import { DEFAULT_MODEL, isModelAllowed } from "@/lib/models";
import { getOpenRouter } from "@/lib/openrouter";
import { consumeMessageCredit, refundMessageCredit } from "@/lib/usage";
import { logError } from "@/lib/log";
import { consume } from "@/lib/rate-limit";

export const chatRoutes = new Hono<{ Variables: AppVariables }>();

// Caps what one request can cost. ~4 chars per token.
const MAX_MESSAGE_CHARS = 16_000;
const HISTORY_LIMIT = 40;
// Without this, 40 long messages would send ~160k tokens on every request.
const HISTORY_CHARS = 100_000;

/** Free models can go silent. Ends before Vercel's 60s cut-off, which would skip the refund. */
export const MODEL_TIMEOUT = { firstChunkMs: 25_000, chunkMs: 15_000, totalMs: 55_000 };

const bodySchema = z.object({
  id: z.string().uuid(),
  model: z.string().min(1).optional(),
  message: z.object({
    id: z.string().min(1).max(100),
    role: z.literal("user"),
    parts: z
      .array(z.object({
          type: z.literal("text"),
          // Postgres cannot store NUL.
          text: z.string().transform((text) => text.replaceAll("\0", "")),
        }))
      .min(1)
      .max(20),
  }),
});

chatRoutes.post("/", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const parsed = bodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Invalid chat request." }, 400);
  }
  const { id: chatId, model: requestedModel } = parsed.data;
  const userMessage: UIMessage = parsed.data.message;
  const userText = parsed.data.message.parts.map((p) => p.text).join("");
  if (!userText.trim()) {
    return c.json({ error: "Message is empty." }, 400);
  }
  if (userText.length > MAX_MESSAGE_CHARS) {
    return c.json(
      { error: `Message is too long (max ${MAX_MESSAGE_CHARS.toLocaleString()} characters).` },
      413,
    );
  }

  const db = getDb();
  const [chat] = await db
    .select({ title: chats.title, model: chats.model })
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, userId)))
    .limit(1);

  if (!chat) {
    return c.json({ error: "Chat not found" }, 404);
  }

  const modelId = requestedModel || chat.model || DEFAULT_MODEL;
  if (!isModelAllowed(modelId, plan)) {
    return c.json(
      {
        error: "That model is not available on your plan.",
      },
      403,
    );
  }

  const burst = await consume(`chat:${userId}`, { window: 60, max: 10 });
  if (!burst.allowed) {
    c.header("Retry-After", String(burst.retryAfter));
    return c.json(
      { error: `Too many messages. Try again in ${burst.retryAfter}s.`, code: "rate" },
      429,
    );
  }

  const credit = await consumeMessageCredit(userId, plan);
  if (!credit.ok) {
    return c.json(
      {
        error: `You reached your limit of ${credit.limit} messages today. It resets at midnight UTC.`,
        code: "quota",
      },
      429,
    );
  }

  // Every failure from here on must give the credit back.
  try {
  // Regenerate and edit resend a stored turn: the thread is rewound to it.
  const [resent] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(
      and(
        eq(messages.id, userMessage.id),
        eq(messages.chatId, chatId),
        eq(messages.role, "user"),
      ),
    )
    .limit(1);
  // Compared in SQL because a JS Date drops the microseconds.
  const resentAt = sql`(select created_at from messages where id = ${userMessage.id})`;

  // History always comes from the database; the client only sends the new turn.
  const existing = await db
    .select({ id: messages.id, role: messages.role, parts: messages.parts })
    .from(messages)
    .where(
      and(
        eq(messages.chatId, chatId),
        resent ? lt(messages.createdAt, resentAt) : undefined,
      ),
    )
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(HISTORY_LIMIT);
  let budget = HISTORY_CHARS;
  const tooLong = existing.findIndex((m) => (budget -= JSON.stringify(m.parts).length) < 0);
  if (tooLong !== -1) existing.length = tooLong;
  existing.reverse();

  if (!resent) {
    const inserted = await db
      .insert(messages)
      .values({ id: userMessage.id, chatId, role: "user", parts: userMessage.parts })
      .onConflictDoNothing()
      .returning({ id: messages.id });
    if (inserted.length === 0) {
      await refundMessageCredit(userId);
      return c.json({ error: "Message id already in use." }, 409);
    }
  }

  const uiMessages: UIMessage[] = [
    ...existing,
    userMessage,
  ];

  const [updated] = await db
    .update(chats)
    .set({
      model: modelId,
      updatedAt: new Date(),
      ...(chat.title === "New chat" && { title: userText.trim().slice(0, 60) }),
    })
    .where(eq(chats.id, chatId))
    .returning({ id: chats.id, title: chats.title, updatedAt: chats.updatedAt });

    let usage: LanguageModelUsage | undefined;
    const result = streamText({
      model: getOpenRouter().chat(modelId),
      system: "You are a helpful, concise AI assistant.",
      messages: await convertToModelMessages(uiMessages),
      maxOutputTokens: 4096,
      // Failed tries count against the shared free daily quota too.
      maxRetries: 0,
      timeout: MODEL_TIMEOUT,
      // The model error is logged once, by the stream's own onError below.
      onError: () => {},
      onEnd: ({ totalUsage }) => {
        usage = totalUsage;
      },
      abortSignal: c.req.raw.signal,
    });

    return createUIMessageStreamResponse({
      headers: { "X-Chat-Update": encodeURIComponent(JSON.stringify(updated)) },
      stream: toUIMessageStream({
        stream: result.stream,
        originalMessages: [userMessage],
        generateMessageId: generateId,
        onError: (error) => {
          logError("chat stream", error);
          return "The free models did not respond. They are busy or out of messages for today. Try again later.";
        },
        onEnd: async ({ responseMessage }) => {
          const hasText = responseMessage.parts.some(
            (p) => p.type === "text" && p.text.trim().length > 0,
          );
          if (!hasText) {
            // Nothing usable came back, so the user should not pay for it.
            await refundMessageCredit(userId);
            return;
          }
          await db.transaction(async (tx) => {
            if (resent) {
              // Old turns go only now, so a failed retry never loses them.
              await tx
                .delete(messages)
                .where(
                  and(eq(messages.chatId, chatId), gt(messages.createdAt, resentAt)),
                );
              await tx
                .update(messages)
                .set({ parts: userMessage.parts })
                .where(eq(messages.id, userMessage.id));
            }
            await tx.insert(messages).values({
              id: responseMessage.id,
              chatId,
              role: "assistant",
              parts: responseMessage.parts,
              model: modelId,
              inputTokens: usage?.inputTokens,
              outputTokens: usage?.outputTokens,
            });
            await tx
              .update(chats)
              .set({ updatedAt: new Date() })
              .where(eq(chats.id, chatId));
          });
        },
      }),
    });
  } catch (error) {
    logError("chat", error);
    await refundMessageCredit(userId);
    return c.json({ error: "Could not start the reply. Try again." }, 500);
  }
});
