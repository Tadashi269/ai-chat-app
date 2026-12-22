import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { FREE_DAILY_LIMIT } from "@/lib/models";
import { consume } from "@/lib/rate-limit";
import { consumeMessageCredit, getUsageCount, refundMessageCredit } from "@/lib/usage";

// Needs a real Postgres: the guarantees under test live in SQL.
describe("usage and rate limits (Postgres)", { skip: !process.env.DATABASE_URL }, () => {
  const userId = `test-${randomUUID()}`;

  before(async () => {
    await getDb().insert(user).values({ id: userId, name: "t", email: `${userId}@test.local` });
  });
  after(async () => {
    await getDb().delete(user).where(eq(user.id, userId));
  });

  it("never grants more than the daily limit under concurrent requests", async () => {
    const results = await Promise.all(
      Array.from({ length: FREE_DAILY_LIMIT + 15 }, () => consumeMessageCredit(userId, "free")),
    );
    assert.equal(results.filter((r) => r.ok).length, FREE_DAILY_LIMIT);
    assert.equal(await getUsageCount(userId), FREE_DAILY_LIMIT);

    await refundMessageCredit(userId);
    assert.equal(await getUsageCount(userId), FREE_DAILY_LIMIT - 1);
    assert.equal((await consumeMessageCredit(userId, "free")).ok, true);
  });

  it("rate limit allows exactly max requests per window, concurrently", async () => {
    const key = `test:${randomUUID()}`;
    const results = await Promise.all(
      Array.from({ length: 15 }, () => consume(key, { window: 60, max: 10 })),
    );
    assert.equal(results.filter((r) => r.allowed).length, 10);
    const blocked = results.find((r) => !r.allowed);
    assert.ok((blocked?.retryAfter ?? 0) > 0);
    assert.ok((blocked?.retryAfter ?? Infinity) <= 60);
  });

  it("rate limit resets after the window", async () => {
    const key = `test:${randomUUID()}`;
    assert.equal((await consume(key, { window: 1, max: 1 })).allowed, true);
    assert.equal((await consume(key, { window: 1, max: 1 })).allowed, false);
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal((await consume(key, { window: 1, max: 1 })).allowed, true);
  });
});
