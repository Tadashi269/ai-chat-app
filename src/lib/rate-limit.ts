import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

/**
 * Records one request against `key` and reports whether it fits in the window.
 * A single upsert, so concurrent requests cannot all slip past a stale read.
 * Matches Better Auth's rate-limit storage contract (`window` in seconds).
 */
export async function consume(
  key: string,
  rule: { window: number; max: number },
): Promise<{ allowed: boolean; retryAfter: number | null }> {
  const now = Date.now();
  const windowMs = rule.window * 1000;
  const rows = await getDb().execute<{ count: number; window_start: string }>(sql`
    insert into rate_limit (key, count, window_start) values (${key}, 1, ${now})
    on conflict (key) do update set
      count = case when rate_limit.window_start <= ${now - windowMs} then 1 else rate_limit.count + 1 end,
      window_start = case when rate_limit.window_start <= ${now - windowMs} then ${now} else rate_limit.window_start end
    returning count, window_start
  `);
  // Keys hold IP addresses, so old ones are cleared as traffic comes in.
  if (Math.random() < 0.01) {
    await getDb().execute(sql`delete from rate_limit where window_start < ${now - 86_400_000}`);
  }
  const row = rows[0];
  if (row.count <= rule.max) return { allowed: true, retryAfter: null };
  const retryMs = Number(row.window_start) + windowMs - now;
  return { allowed: false, retryAfter: Math.max(1, Math.ceil(retryMs / 1000)) };
}
