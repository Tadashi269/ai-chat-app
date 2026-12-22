import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, it } from "node:test";
import { chromium } from "playwright";
import { PASSWORD, startServer } from "./server.mjs";

let app, browser;
before(async () => {
  app = await startServer(3101);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => {
  await browser?.close();
  await app?.stop();
});

it("sign up, chat, stop, edit, rename, change email, delete account", async () => {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => /Content Security Policy|Hydration|Pattern attribute/i.test(m.text()) && problems.push(m.text()));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const say = async (text) => {
    await page.fill("#orbit-message", text);
    await page.keyboard.press("Enter");
  };
  const email = `${randomUUID()}@e2e.test`;

  await page.goto(`${app.origin}/register`);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.fill("#confirm", PASSWORD);
  await button("Register").click();
  await page.getByText("verify your address").waitFor();
  await page.goto((await app.mailTo(email)).link);
  await button("Open the first one").click();

  await say("How do I reverse a list?");
  await page.locator(".hljs-keyword").first().waitFor();
  await page.getByText("1 of 20 today").waitFor();
  await page.locator("aside a", { hasText: "How do I reverse a list?" }).waitFor();

  await say("slow please");
  await page.getByText("word5 ").waitFor();
  await button("Stop").click();
  await button("Regenerate").waitFor();
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByText("word5 ").waitFor();

  await button("Edit").first().click();
  await say("Edited question");
  await page.getByText("Done.").waitFor();
  await button("Regenerate").waitFor();
  await page.reload();
  await button("Regenerate").waitFor();
  assert.equal(await page.locator("article").count(), 2);

  await button("Search the web").click();
  await say("FAIL_SEARCH");
  await page.getByText("Web search did not respond").waitFor();
  await page.goto(app.origin);
  await button("Search the web").click();
  await say("What is new in Python?");
  const source = page.getByRole("listitem").getByRole("link", { name: "Python docs" });
  await source.waitFor();
  assert.equal(await button("Search the web").getAttribute("aria-pressed"), "true");
  await page.reload();
  assert.equal(await source.getAttribute("href"), "https://docs.python.org/3/");
  assert.equal(await page.getByRole("link", { name: "Bad link" }).count(), 0);
  assert.equal(await page.evaluate(() => window.pwned), undefined);
  await page.setViewportSize({ width: 320, height: 700 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.locator("aside a", { hasText: "How do I reverse a list?" }).click();
  await button("Rename").first().waitFor();
  await page.locator("aside li", { hasText: "How do I reverse a list?" }).getByRole("button", { name: "Rename" }).click();
  await page.fill("#rename", "My thread");
  await page.keyboard.press("Enter");
  await page.locator("aside a", { hasText: "My thread" }).waitFor();

  await page.setViewportSize({ width: 320, height: 700 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.getByRole("link", { name: "Settings" }).click();
  const moved = `new-${email}`;
  await page.locator("summary", { hasText: "Change email" }).click();
  await page.fill("#new-email", moved);
  await button("Change email").click();
  await page.goto((await app.mailTo(moved)).link);
  await page.locator("aside", { hasText: moved }).waitFor();

  await page.goto(`${app.origin}/settings`);
  await page.locator("summary", { hasText: "Delete account" }).click();
  await page.fill("#confirm-email", "someone-else@e2e.test");
  assert.equal(await page.locator("#confirm-email").evaluate((el) => el.checkValidity()), false);
  await page.fill("#confirm-email", moved);
  await page.fill("#delete-password", PASSWORD);
  await button("Delete my account").click();
  await page.waitForURL(/\/login/);
  assert.equal((await app.sql`select 1 from "user" where email = ${moved}`).length, 0);
  assert.deepEqual(problems, []);
});
