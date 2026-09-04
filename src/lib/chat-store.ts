import { and, eq, asc, desc } from "drizzle-orm";
import type { UIMessage } from "ai";
import { getDb } from "@/lib/db";
import { chats, messages } from "@/lib/db/schema";

export async function getChatForSession(chatId: string, sessionId: string) {
  const db = getDb();
  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.sessionId, sessionId)))
    .limit(1);

  if (!chat) return null;

  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(asc(messages.createdAt));

  const uiMessages: UIMessage[] = rows.map((m) => ({
    id: m.id,
    role: m.role,
    parts: m.parts,
  }));

  return { chat, messages: uiMessages };
}

export async function listChatsForSession(sessionId: string) {
  const db = getDb();
  return db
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
}
