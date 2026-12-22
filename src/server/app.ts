import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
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
app.use("*", bodyLimit({
    maxSize: 256 * 1024,
    onError: (c) => c.json({ error: "Request is too large." }, 413),
  }));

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
