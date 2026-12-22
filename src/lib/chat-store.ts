import { and, eq, asc, desc } from "drizzle-orm";
import type { UIMessage } from "ai";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { chats, messages } from "@/lib/db/schema";

/** Postgres throws on a malformed uuid; callers treat one as "not found". */
export function isUuid(id: string) {
  return z.uuid().safeParse(id).success;
}

export async function getChatForUser(chatId: string, userId: string) {
  if (!isUuid(chatId)) return null;
  const db = getDb();
  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, userId)))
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

export async function listChatsForUser(userId: string) {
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
    .where(eq(chats.userId, userId))
    .orderBy(desc(chats.updatedAt));
}
