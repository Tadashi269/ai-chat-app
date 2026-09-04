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
import type { AppVariables } from "@/lib/session";
import { DEFAULT_MODEL, getOpenRouter } from "@/lib/openrouter";

export const chatRoutes = new Hono<{ Variables: AppVariables }>();

chatRoutes.post("/", async (c) => {
  const sessionId = c.get("sessionId");
  const body = await c.req.json();

  const chatId = body.id as string | undefined;
  const incomingMessages = (body.messages ?? []) as UIMessage[];
  const singleMessage = body.message as UIMessage | undefined;

  if (!chatId) {
    return c.json({ error: "Chat id is required" }, 400);
  }

  const db = getDb();
  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.sessionId, sessionId)))
    .limit(1);

  if (!chat) {
    return c.json({ error: "Chat not found" }, 404);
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

    if (chat.title === "New chat") {
      const textPart = lastUser.parts.find((p) => p.type === "text");
      const title =
        textPart && "text" in textPart
          ? textPart.text.slice(0, 60) || "New chat"
          : "New chat";
      await db
        .update(chats)
        .set({ title, updatedAt: new Date() })
        .where(eq(chats.id, chatId));
    } else {
      await db
        .update(chats)
        .set({ updatedAt: new Date() })
        .where(eq(chats.id, chatId));
    }
  }

  const openrouter = getOpenRouter();
  const modelId = chat.model || DEFAULT_MODEL;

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
              return "OpenRouter rejected the API key (401). Set a valid OPENROUTER_API_KEY in .env.local from https://openrouter.ai/keys, then restart the dev server.";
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
                .set({ parts: msg.parts })
                .where(eq(messages.id, msg.id));
            } else {
              await db.insert(messages).values({
                id: msg.id,
                chatId,
                role: msg.role,
                parts: msg.parts,
              });
            }
          }
          await db
            .update(chats)
            .set({ updatedAt: new Date() })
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
