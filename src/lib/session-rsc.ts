import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { SESSION_COOKIE } from "@/lib/session";

/** Read existing session from cookie for RSC; does not create one. */
export async function getSessionIdFromCookies(): Promise<string | null> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(SESSION_COOKIE)?.value;
  if (!existing) return null;

  try {
    const db = getDb();
    const found = await db.query.sessions.findFirst({
      where: eq(sessions.id, existing),
    });
    return found?.id ?? null;
  } catch {
    return null;
  }
}
