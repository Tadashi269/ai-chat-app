# Orbit

A streaming AI chat product. You sign in, pick a model, and talk. Replies stream in from [OpenRouter](https://openrouter.ai) and are saved to Postgres under your account.

The app owns one OpenRouter key. Users do not paste their own keys. Access is gated by plan: Free for fast models and a daily cap, Pro for the rest.

## Features

- Email/password accounts (Google sign-in if you configure OAuth)
- Threads that belong to the signed-in user
- Streaming replies with a live caret while tokens arrive
- Curated model picker (per thread, changeable before send)
- Free vs Pro plans, with Stripe Checkout and Customer Portal when Stripe is configured
- Dark / light theme, persisted in the browser

## Stack

| Layer | Choice |
| --- | --- |
| UI | Next.js 16 App Router, React 19, Tailwind CSS 4 |
| API | Hono on the Next.js Node runtime (`hono/vercel`) |
| Models | Vercel AI SDK + `@openrouter/ai-sdk-provider` |
| Auth | Better Auth (sessions in Postgres) |
| Billing | Stripe subscriptions |
| Database | PostgreSQL + Drizzle ORM |

## Plans and models

| Plan | Daily messages | Models |
| --- | --- | --- |
| Free | 20 (UTC day) | GPT-4o mini, Gemini Flash |
| Pro | No cap | Free models plus GPT-4o and Claude Sonnet |

The catalog lives in [`src/lib/models.ts`](src/lib/models.ts). Anything not on that list is rejected by the server.

## Local setup

You need Node 22+, a Postgres database, and an [OpenRouter API key](https://openrouter.ai/keys).

```bash
git clone https://github.com/Tadashi269/ai-chat-app.git
cd ai-chat-app
cp .env.example .env.local
```

Edit `.env.local` and set at least:

```
DATABASE_URL=postgresql://USER@localhost:5432/ai_chat
OPENROUTER_API_KEY=sk-or-v1-...
BETTER_AUTH_SECRET=<at-least-32-random-chars>
BETTER_AUTH_URL=http://localhost:3000
```

Then:

```bash
npm install
npm run db:push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), register, and start a thread.

`drizzle-kit` reads `.env.local`. If `db:push` cannot find `DATABASE_URL`, the URL is missing or still a placeholder.

## Optional configuration

**Google sign-in** — set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Authorized redirect URI:

```
{BETTER_AUTH_URL}/api/auth/callback/google
```

**Password reset** — set `RESEND_API_KEY` and `EMAIL_FROM`. Without them, the forgot-password screen cannot send mail.

**Pro billing** — set `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID`, and `STRIPE_WEBHOOK_SECRET`. Until those exist, Settings shows that billing is not configured. Chat still works on Free.

Forward Stripe webhooks locally with:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run db:push` | Apply the Drizzle schema to Postgres |
| `npm run db:studio` | Drizzle Studio |
| `npm run lint` | ESLint |

## How a message is handled

1. The browser posts to `POST /api/chat` with the thread id, messages, and selected model.
2. Hono checks the Better Auth session, plan, model allow-list, and Free quota.
3. The user turn is stored. `streamText` calls OpenRouter.
4. Tokens stream back with the AI SDK UI protocol. `useChat` renders them.
5. When the stream ends, the assistant message (and the model used) is saved.

## Project layout

```
src/
  app/                 Pages, auth/stripe routes, Hono catch-all
  app/(app)/           Signed-in shell: home, /chat/[id], /settings
  components/          Transcript, sidebar, auth form, theme toggle
  lib/                 Auth, DB, models, Stripe, usage
  server/              Hono app and chat/models/me routes
  proxy.ts             Redirects unsigned users to /login
```

Better Auth is mounted at `/api/auth/*`. That path wins over the Hono catch-all at `/api/[[...route]]`. Do not fold auth into Hono without updating that split.

## API (signed-in unless noted)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Health check (public) |
| GET, POST | `/api/chats` | List / create threads |
| GET, PATCH, DELETE | `/api/chats/:id` | Load, change model, delete |
| POST | `/api/chat` | Stream a reply |
| GET | `/api/models` | Catalog for the current plan |
| GET, PATCH | `/api/me` | Account, usage, default model |
| * | `/api/auth/*` | Better Auth |
| POST | `/api/stripe/checkout` | Start Pro checkout |
| POST | `/api/stripe/portal` | Stripe customer portal |
| POST | `/api/stripe/webhook` | Stripe events |

## Deploy (Vercel)

1. Import the GitHub repo.
2. Set the same env vars as `.env.example` (use your production `BETTER_AUTH_URL` and Google redirect).
3. Run `npm run db:push` against the production database.
4. Deploy. Point Stripe webhooks at `https://<your-domain>/api/stripe/webhook`.

## License

Private project unless you add a license file.
