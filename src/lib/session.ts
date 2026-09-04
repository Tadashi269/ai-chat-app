import { getCookie, setCookie } from "hono/cookie";
import type { Context, Next } from "hono";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sessions } from "@/lib/db/schema";

export const SESSION_COOKIE = "ai_chat_session";

export type AppVariables = {
  sessionId: string;
};

export async function sessionMiddleware(c: Context, next: Next) {
  const db = getDb();
  let sessionId = getCookie(c, SESSION_COOKIE);

  if (sessionId) {
    const found = await db.query.sessions.findFirst({
      where: eq(sessions.id, sessionId),
    });
    if (!found) sessionId = undefined;
  }

  if (!sessionId) {
    const [created] = await db.insert(sessions).values({}).returning();
    sessionId = created.id;
    setCookie(c, SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      secure: process.env.NODE_ENV === "production",
    });
  }

  c.set("sessionId", sessionId);
  await next();
}
