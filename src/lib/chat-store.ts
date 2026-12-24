import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { chats, messages } from "@/lib/db/schema";

export const PAGE_SIZE = 50;

export function isUuid(id: string) {
  return z.uuid().safeParse(id).success;
}

const cursorSchema = z.object({
  time: z.iso.datetime(),
  id: z.string().min(1).refine((id) => !id.includes("\0")),
});
type Cursor = z.infer<typeof cursorSchema>;

// Undefined preserves the original unpaged API. Null requests the newest page.
export function parseCursor(value: string | undefined, forChats = false) {
  if (value === undefined) return undefined;
  if (!value) return null;
  try {
    const cursor = cursorSchema.parse(JSON.parse(value));
    if (forChats && !isUuid(cursor.id)) return false;
    return cursor;
  } catch {
    return false;
  }
}

// Preserve PostgreSQL microseconds. A JavaScript Date loses the last three digits.
function cursorTime(
  column: typeof chats.updatedAt | typeof messages.createdAt,
) {
  return sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}

function pageRows<T extends { id: string }>(
  rows: { item: T; time: string }[],
  limit: number | undefined,
) {
  const more = limit !== undefined && rows.length > limit;
  if (more) rows.pop();
  const last = rows.at(-1);
  const nextCursor =
    more && last ? JSON.stringify({ time: last.time, id: last.item.id }) : null;
  return { items: rows.map(({ item }) => item), nextCursor };
}

const messageFields = {
  id: messages.id,
  role: messages.role,
  parts: messages.parts,
};

export async function getChatForUser(
  chatId: string,
  userId: string,
  cursor?: Cursor | null,
) {
  if (!isUuid(chatId)) return null;
  const db = getDb();
  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, userId)))
    .limit(1);

  if (!chat) return null;

  const query = db
    .select({ item: messageFields, time: cursorTime(messages.createdAt) })
    .from(messages)
    .where(
      and(
        eq(messages.chatId, chatId),
        cursor
          ? sql`(${messages.createdAt}, ${messages.id}) < (${cursor.time}::timestamptz, ${cursor.id})`
          : undefined,
      ),
    )
    .orderBy(desc(messages.createdAt), desc(messages.id));
  const paged = cursor !== undefined;
  const rows = await (paged ? query.limit(PAGE_SIZE + 1) : query);
  const { items, nextCursor } = pageRows(rows, paged ? PAGE_SIZE : undefined);
  return { chat, messages: items.reverse(), nextCursor };
}

export async function listChatsForUser(
  userId: string,
  { cursor, q, limit = PAGE_SIZE }: { cursor?: Cursor | null; q?: string; limit?: number } = {},
) {
  const query = getDb()
    .select({
      item: {
        id: chats.id,
        title: chats.title,
        model: chats.model,
        createdAt: chats.createdAt,
        updatedAt: chats.updatedAt,
      },
      time: cursorTime(chats.updatedAt),
    })
    .from(chats)
    .where(
      and(
        eq(chats.userId, userId),
        q ? sql`position(${q} in lower(${chats.title})) > 0` : undefined,
        cursor
          ? sql`(${chats.updatedAt}, ${chats.id}) < (${cursor.time}::timestamptz, ${cursor.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(chats.updatedAt), desc(chats.id));
  const { items, nextCursor } = pageRows(await query.limit(limit + 1), limit);
  return { chats: items, nextCursor, hasMore: nextCursor !== null };
}
