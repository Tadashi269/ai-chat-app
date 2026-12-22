import { Hono } from "hono";
import { sessionMiddleware, type AppVariables } from "@/server/auth-middleware";
import { chatsRoutes } from "@/server/routes/chats";
import { chatRoutes } from "@/server/routes/chat";
import { modelsRoutes } from "@/server/routes/models";
import { meRoutes } from "@/server/routes/me";

const app = new Hono<{ Variables: AppVariables }>().basePath("/api");

app.onError((err, c) => {
  console.error("[api]", err);
  return c.json({ error: "Something went wrong. Try again." }, 500);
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
