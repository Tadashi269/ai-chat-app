import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { usageDaily, user } from "@/lib/db/schema";
import { FREE_DAILY_LIMIT, type Plan } from "@/lib/models";

function utcDay() {
  return new Date().toISOString().slice(0, 10);
}

export async function getPlan(userId: string): Promise<Plan> {
  const db = getDb();
  const [row] = await db
    .select({ plan: user.plan })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row?.plan === "pro" ? "pro" : "free";
}

export async function getUsageCount(userId: string) {
  const db = getDb();
  const [row] = await db
    .select({ count: usageDaily.count })
    .from(usageDaily)
    .where(and(eq(usageDaily.userId, userId), eq(usageDaily.day, utcDay())))
    .limit(1);
  return row?.count ?? 0;
}

export async function consumeMessageCredit(userId: string, plan: Plan) {
  if (plan === "pro") {
    return { ok: true as const, used: await getUsageCount(userId), limit: null };
  }

  const db = getDb();
  const day = utcDay();
  const used = await getUsageCount(userId);
  if (used >= FREE_DAILY_LIMIT) {
    return {
      ok: false as const,
      used,
      limit: FREE_DAILY_LIMIT,
    };
  }

  await db
    .insert(usageDaily)
    .values({ userId, day, count: 1 })
    .onConflictDoUpdate({
      target: [usageDaily.userId, usageDaily.day],
      set: { count: sql`${usageDaily.count} + 1` },
    });

  return { ok: true as const, used: used + 1, limit: FREE_DAILY_LIMIT };
}
