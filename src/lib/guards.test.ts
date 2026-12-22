import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkEnv } from "@/lib/env";
import { scrub } from "@/lib/log";
import { MODEL_CATALOG } from "@/lib/models";
import { safeNext } from "@/lib/safe-next";

const good = {
  DATABASE_URL: "postgresql://localhost/x",
  OPENROUTER_API_KEY: "sk-or-v1-abcdefghijklmnop",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "https://orbit.test",
};

describe("checkEnv", () => {
  it("accepts the minimum and complete groups", () => {
    checkEnv(good);
    checkEnv({ ...good, STRIPE_SECRET_KEY: "a", STRIPE_WEBHOOK_SECRET: "b", STRIPE_PRO_PRICE_ID: "c" });
    checkEnv({ ...good, GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" });
  });

  it("names every bad setting without printing its value", () => {
    assert.throws(
      () => checkEnv({ ...good, BETTER_AUTH_SECRET: "too-short", DATABASE_URL: undefined }),
      (e: Error) =>
        e.message.includes("BETTER_AUTH_SECRET") &&
        e.message.includes("DATABASE_URL") &&
        !e.message.includes("too-short"),
    );
  });

  it("refuses half-configured services", () => {
    assert.throws(() => checkEnv({ ...good, STRIPE_SECRET_KEY: "a", STRIPE_PRO_PRICE_ID: "c" }), /STRIPE_WEBHOOK_SECRET/);
    assert.throws(() => checkEnv({ ...good, RESEND_API_KEY: "a" }), /EMAIL_FROM/);
  });
});

it("safeNext keeps only paths on this site", () => {
  assert.equal(safeNext("/chat/1?a=b"), "/chat/1?a=b");
  for (const bad of [null, "", "//evil.com", "/\\evil.com", "/\t/evil.com", "https://evil.com", "javascript:x"]) {
    assert.equal(safeNext(bad), "/");
  }
});

it("scrub drops the values a database error carries", () => {
  assert.equal(scrub("Failed query: insert\nparams: my private message"), "Failed query: insert");
});

it("offers only models that cost nothing", () => {
  assert.ok(MODEL_CATALOG.length > 0);
  for (const { id } of MODEL_CATALOG) assert.ok(id === "openrouter/free" || id.endsWith(":free"), id);
});
