import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { usageDaily, user } from "@/lib/db/schema";
import { dailyLimit, type Plan } from "@/lib/models";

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

/** Takes one message from today's allowance. Check and increment are one statement. */
export async function consumeMessageCredit(userId: string, plan: Plan) {
  const limit = dailyLimit(plan);
  const rows = await getDb()
    .insert(usageDaily)
    .values({ userId, day: utcDay(), count: 1 })
    .onConflictDoUpdate({
      target: [usageDaily.userId, usageDaily.day],
      set: { count: sql`${usageDaily.count} + 1` },
      setWhere: sql`${usageDaily.count} < ${limit}`,
    })
    .returning({ count: usageDaily.count });

  if (rows.length === 0) return { ok: false as const, used: limit, limit };
  return { ok: true as const, used: rows[0].count, limit };
}

/** Gives a credit back when the model produced nothing (provider error, early abort). */
export async function refundMessageCredit(userId: string) {
  await getDb()
    .update(usageDaily)
    .set({ count: sql`greatest(${usageDaily.count} - 1, 0)` })
    .where(and(eq(usageDaily.userId, userId), eq(usageDaily.day, utcDay())));
}
