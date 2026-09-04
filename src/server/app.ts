import { Hono } from "hono";
import { sessionMiddleware, type AppVariables } from "@/lib/session";
import { chatsRoutes } from "@/server/routes/chats";
import { chatRoutes } from "@/server/routes/chat";

const app = new Hono<{ Variables: AppVariables }>().basePath("/api");

app.onError((err, c) => {
  console.error("[api]", err);
  const message =
    err instanceof Error ? err.message : "Unexpected server error";
  return c.json({ error: message }, 500);
});

app.get("/health", (c) => c.json({ ok: true }));

app.use("*", sessionMiddleware);

app.route("/chats", chatsRoutes);
app.route("/chat", chatRoutes);

export { app };
