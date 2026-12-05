import { Hono } from "hono";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { getDb } from "@/lib/db";
import { chats, messages } from "@/lib/db/schema";
import type { AppVariables } from "@/server/auth-middleware";
import { DEFAULT_MODEL, isModelAllowed } from "@/lib/models";
import { getOpenRouter } from "@/lib/openrouter";
import { consumeMessageCredit, refundMessageCredit } from "@/lib/usage";
import { consume } from "@/lib/rate-limit";

export const chatRoutes = new Hono<{ Variables: AppVariables }>();

// Caps what one request can cost. ~4 chars per token.
const MAX_MESSAGE_CHARS = 16_000;
// shortcut: plain message-count window, upgrade to token-aware trimming if long chats hit model context limits.
const HISTORY_LIMIT = 40;

const bodySchema = z.object({
  id: z.string().uuid(),
  model: z.string().min(1).optional(),
  message: z.object({
    id: z.string().min(1).max(100),
    role: z.literal("user"),
    parts: z
      .array(z.object({ type: z.literal("text"), text: z.string() }))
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
    .select()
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
        error:
          "That model is not on your plan. Upgrade to Pro, or pick a Free model.",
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
        error:
          plan === "pro"
            ? `You reached the fair-use limit of ${credit.limit} messages today. It resets at midnight UTC.`
            : `Free plan is ${credit.limit} messages per day. Upgrade to Pro to keep going.`,
        code: "quota",
      },
      429,
    );
  }

  // History always comes from the database; the client only sends the new turn.
  const existing = await db
    .select()
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(desc(messages.createdAt))
    .limit(HISTORY_LIMIT);
  existing.reverse();

  const alreadyStored = existing.some(
    (m) => m.id === userMessage.id && m.role === "user",
  );
  if (!alreadyStored) {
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
    ...existing
      .filter((m) => m.id !== userMessage.id)
      .map((m) => ({ id: m.id, role: m.role, parts: m.parts })),
    userMessage,
  ];

  const updates: { title?: string; model: string; updatedAt: Date } = {
    model: modelId,
    updatedAt: new Date(),
  };
  if (chat.title === "New chat") {
    updates.title = userText.trim().slice(0, 60) || "New chat";
  }
  await db.update(chats).set(updates).where(eq(chats.id, chatId));

  try {
    const result = streamText({
      model: getOpenRouter().chat(modelId),
      system: "You are a helpful, concise AI assistant.",
      messages: await convertToModelMessages(uiMessages),
      maxOutputTokens: 4096,
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        originalMessages: uiMessages,
        generateMessageId: generateId,
        onError: (error) => {
          console.error("[chat stream]", error);
          return "The model failed to respond. Try again, or pick another model.";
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
          await db
            .insert(messages)
            .values({
              id: responseMessage.id,
              chatId,
              role: "assistant",
              parts: responseMessage.parts,
              model: modelId,
            });
          await db
            .update(chats)
            .set({ updatedAt: new Date() })
            .where(eq(chats.id, chatId));
        },
      }),
    });
  } catch (error) {
    console.error("[chat]", error);
    await refundMessageCredit(userId);
    return c.json({ error: "Could not start the reply. Try again." }, 500);
  }
});
