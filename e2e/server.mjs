// Runs the production build against stubbed services. Needs `npm run build` and DATABASE_URL.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import postgres from "postgres";

export const PASSWORD = "correct-horse-1";
const testEnv = parseEnv(readFileSync(new URL("./test.env", import.meta.url), "utf8"));
export const SECRETS = Object.fromEntries(
  Object.entries(testEnv).filter(([, value]) => value.includes("e2e_secret") || value.includes("e2e-secret")),
);

export async function startServer(port, env = {}) {
  const origin = `http://localhost:${port}`;
  const mailFile = join(mkdtempSync(join(tmpdir(), "orbit-e2e-")), "mail");
  writeFileSync(mailFile, "");
  const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
  let log = "";
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: {
      ...process.env,
      ...testEnv,
      BETTER_AUTH_URL: origin,
      NODE_OPTIONS: `--import ${new URL("./stub.mjs", import.meta.url).href}`,
      STUB_MAIL: mailFile,
      ...env,
    },
  });
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const up = async () => (await fetch(`${origin}/api/health`).catch(() => null))?.ok;
  for (let i = 0; !(await up()); i++) {
    if (i > 100 || child.exitCode !== null) throw new Error(`Server did not start:\n${log}`);
    await new Promise((r) => setTimeout(r, 200));
  }

  const mailTo = async (address) => {
    for (let i = 0; i < 50; i++) {
      const mails = readFileSync(mailFile, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
      const mail = mails.filter((m) => [m.to].flat().includes(address)).at(-1);
      if (mail) return { ...mail, link: mail.text.match(/https?:\S+/)?.[0] };
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`No mail to ${address}`);
  };

  /** A visitor with their own cookies and IP address. */
  const visitor = () => {
    const jar = new Map();
    const ip = `198.51.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;
    const request = async (path, { method = "GET", body, headers } = {}) => {
      const res = await fetch(path.startsWith("http") ? path : origin + path, {
        method,
        redirect: "manual",
        headers: {
          Origin: origin,
          "X-Forwarded-For": ip,
          Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
          ...(body !== undefined && { "Content-Type": "application/json" }),
          ...headers,
        },
        body: body === undefined || typeof body === "string" ? body : JSON.stringify(body),
      });
      for (const cookie of res.headers.getSetCookie()) {
        const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/);
        if (value) jar.set(name, value);
        else jar.delete(name);
      }
      return res;
    };
    return { jar, request };
  };

  /** Registers through the real sign-up and email verification. */
  const member = async () => {
    const v = visitor();
    const email = `${randomUUID()}@e2e.test`;
    await v.request("/api/auth/sign-up/email", {
      method: "POST",
      body: { email, password: PASSWORD, name: "e2e" },
    });
    await v.request((await mailTo(email)).link);
    const [row] = await sql`select id from "user" where email = ${email}`;
    return { ...v, email, id: row.id };
  };

  const newChat = async (who) =>
    (await (await who.request("/api/chats", { method: "POST", body: {} })).json()).chat.id;
  const message = (text, id = randomUUID()) => ({ id, role: "user", parts: [{ type: "text", text }] });
  const send = async (who, id, text, more = {}) => {
    const res = await who.request("/api/chat", { method: "POST", body: { id, message: message(text), ...more } });
    return { status: res.status, headers: res.headers, text: await res.text() };
  };

  return {
    origin, sql, mailTo, visitor, member, newChat, message, send,
    log: () => log,
    stop: async () => {
      await sql`delete from "user" where email like '%@e2e.test'`;
      await sql.end();
      child.kill();
    },
  };
}
