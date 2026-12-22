import assert from "node:assert/strict";
import { it } from "node:test";
import { app } from "@/server/app";

it("limits request size without ever reading the body", { skip: !process.env.DATABASE_URL }, async () => {
  const send = async (method: string, headers: Record<string, string> = {}) => {
    // Vercel hands over a body stream even for a DELETE, and it cannot be read twice.
    const body = new ReadableStream({ pull: () => { throw new Error("body was read"); } }, { highWaterMark: 0 });
    const init = { method, headers, body, duplex: "half" };
    return (await app.request("/api/chats/x", init as RequestInit)).status;
  };
  assert.equal(await send("DELETE"), 401);
  assert.equal(await send("PATCH", { "content-length": "2" }), 401);
  assert.equal(await send("PATCH", { "content-length": "300000" }), 413);
  assert.equal(await send("PATCH"), 411);
});
