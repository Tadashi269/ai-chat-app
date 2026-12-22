import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { logError } from "@/lib/log";
import { sessionMiddleware, type AppVariables } from "@/server/auth-middleware";
import { chatsRoutes } from "@/server/routes/chats";
import { chatRoutes } from "@/server/routes/chat";
import { modelsRoutes } from "@/server/routes/models";
import { meRoutes } from "@/server/routes/me";

const app = new Hono<{ Variables: AppVariables }>().basePath("/api");

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  logError("api", err);
  return c.json({ error: "Something went wrong. Try again." }, 500);
});

// Comfortably fits a 16,000 character message, even fully escaped.
const MAX_BODY = 256 * 1024;

// Reads only the headers. Hono's bodyLimit re-creates requests that state no
// length, which fails on Vercel and broke every DELETE there.
app.use("*", async (c, next) => {
  if (["GET", "HEAD", "DELETE"].includes(c.req.method)) return next();
  const length = c.req.header("content-length");
  if (!length || c.req.header("transfer-encoding")) {
    return c.json({ error: "Request must state its length." }, 411);
  }
  if (Number(length) > MAX_BODY) return c.json({ error: "Request is too large." }, 413);
  return next();
});

app.get("/health", (c) => c.json({ ok: true }));

app.use("*", async (c, next) => {
  if (c.req.path === "/api/health") return next();
  return sessionMiddleware(c, next);
});

app.route("/chats", chatsRoutes);
app.route("/chat", chatRoutes);
app.route("/models", modelsRoutes);
app.route("/me", meRoutes);

export { app };
