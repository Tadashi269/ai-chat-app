# Orbit — AI Chat App

Streaming chat UI on **Next.js**, API on **Hono** (Vercel adapter), models via **OpenRouter** + **Vercel AI SDK**, persistence in **Postgres** (Drizzle).

## Stack

- Next.js App Router (UI + deploy target)
- Hono at `/api/*` via `hono/vercel`
- AI SDK (`ai`, `@ai-sdk/react`, `@openrouter/ai-sdk-provider`)
- Postgres + Drizzle ORM
- Cookie-based anonymous sessions (no login for MVP)

## Setup

1. Copy env file and fill in values:

```bash
cp .env.example .env.local
```

2. Create a Postgres database and set `DATABASE_URL`.

3. Push the schema:

```bash
npm run db:push
```

4. Install (if needed) and run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), click **New**, and chat.

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run db:push` | Push Drizzle schema to Postgres |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run db:generate` | Generate SQL migrations |

## Deploy (Vercel)

1. Push the repo and import the project in Vercel.
2. Set `DATABASE_URL`, `OPENROUTER_API_KEY`, and optional `OPENROUTER_MODEL`.
3. Run `npm run db:push` against that database (locally or in a one-off job).
4. Deploy.

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/chats` | List chats for session |
| POST | `/api/chats` | Create chat |
| GET | `/api/chats/:id` | Chat + messages |
| DELETE | `/api/chats/:id` | Delete chat |
| POST | `/api/chat` | Stream assistant reply (AI SDK UI protocol) |

## Project layout

```
src/
  app/                 # Next.js pages + Hono catch-all route
  components/          # Chat UI shell, sidebar, stream view
  lib/                 # DB, session, OpenRouter helpers
  server/              # Hono app + route handlers
```
