import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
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
import { consumeMessageCredit } from "@/lib/usage";

export const chatRoutes = new Hono<{ Variables: AppVariables }>();

chatRoutes.post("/", async (c) => {
  const userId = c.get("userId");
  const plan = c.get("plan");
  const body = await c.req.json();

  const chatId = body.id as string | undefined;
  const incomingMessages = (body.messages ?? []) as UIMessage[];
  const singleMessage = body.message as UIMessage | undefined;
  const requestedModel =
    typeof body.model === "string" && body.model.length > 0
      ? body.model
      : undefined;

  if (!chatId) {
    return c.json({ error: "Chat id is required" }, 400);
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

  const credit = await consumeMessageCredit(userId, plan);
  if (!credit.ok) {
    return c.json(
      {
        error: `Free plan is ${credit.limit} messages per day. Upgrade to Pro to keep going.`,
        code: "quota",
      },
      429,
    );
  }

  const existing = await db
    .select()
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(messages.createdAt);

  const previousMessages: UIMessage[] = existing.map((m) => ({
    id: m.id,
    role: m.role,
    parts: m.parts,
  }));

  const uiMessages: UIMessage[] = singleMessage
    ? [...previousMessages, singleMessage]
    : incomingMessages.length > 0
      ? incomingMessages
      : previousMessages;

  if (uiMessages.length === 0) {
    return c.json({ error: "No messages provided" }, 400);
  }

  const lastUser = [...uiMessages].reverse().find((m) => m.role === "user");
  if (lastUser) {
    const alreadyStored = existing.some((m) => m.id === lastUser.id);
    if (!alreadyStored) {
      await db.insert(messages).values({
        id: lastUser.id,
        chatId,
        role: lastUser.role,
        parts: lastUser.parts,
      });
    }

    const updates: { title?: string; model: string; updatedAt: Date } = {
      model: modelId,
      updatedAt: new Date(),
    };
    if (chat.title === "New chat") {
      const textPart = lastUser.parts.find((p) => p.type === "text");
      updates.title =
        textPart && "text" in textPart
          ? textPart.text.slice(0, 60) || "New chat"
          : "New chat";
    }
    await db.update(chats).set(updates).where(eq(chats.id, chatId));
  }

  const openrouter = getOpenRouter();

  try {
    const result = streamText({
      model: openrouter.chat(modelId),
      system: "You are a helpful, concise AI assistant.",
      messages: await convertToModelMessages(uiMessages),
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        originalMessages: uiMessages,
        generateMessageId: generateId,
        onError: (error) => {
          console.error("[chat stream]", error);
          if (error instanceof Error) {
            if (
              error.message.includes("User not found") ||
              error.message.includes("401")
            ) {
              return "OpenRouter rejected the API key. Check OPENROUTER_API_KEY on the server.";
            }
            return error.message;
          }
          return "An error occurred while generating a response.";
        },
        onEnd: async ({ messages: finalMessages }) => {
          const assistantMessages = finalMessages.filter(
            (m) => m.role === "assistant",
          );
          for (const msg of assistantMessages) {
            const exists = await db.query.messages.findFirst({
              where: eq(messages.id, msg.id),
            });
            if (exists) {
              await db
                .update(messages)
                .set({ parts: msg.parts, model: modelId })
                .where(eq(messages.id, msg.id));
            } else {
              await db.insert(messages).values({
                id: msg.id,
                chatId,
                role: msg.role,
                parts: msg.parts,
                model: modelId,
              });
            }
          }
          await db
            .update(chats)
            .set({ updatedAt: new Date(), model: modelId })
            .where(eq(chats.id, chatId));
        },
      }),
    });
  } catch (error) {
    console.error("[chat]", error);
    const message =
      error instanceof Error ? error.message : "Failed to start chat stream";
    return c.json({ error: message }, 500);
  }
});
