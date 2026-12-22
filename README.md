# Orbit

A streaming AI chat product. You sign in and talk. Replies stream in from [OpenRouter](https://openrouter.ai) and are saved to Postgres under your account.

The app owns one OpenRouter key. Users do not paste their own keys. It runs as a free demo: only models that cost nothing can be called.

## Features

- Email/password accounts (Google sign-in if you configure OAuth)
- Threads that belong to the signed-in user
- Streaming replies with a live caret while tokens arrive, rendered as markdown with highlighted code
- Copy, regenerate, or edit an earlier message and resend from there
- Thread titles from the first message, rename, and title search
- Account page: change password or email, download your data, delete the account
- Free models only, chosen by OpenRouter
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
| Free | 20 (UTC day) | `openrouter/free` |
| Pro (off unless Stripe is set) | 500 (fair use) | The same |

The catalog lives in [`src/lib/models.ts`](src/lib/models.ts). Anything not on that list is rejected by the server, and a test fails if a paid model is added.

OpenRouter allows 50 free requests a day for the whole app, shared by all users, on an account that has never bought $10 of credits. Companies offering free models may keep what is sent to them.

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
npm run db:migrate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), register, and start a thread.

`drizzle-kit` reads `.env.local`. If `db:migrate` cannot find `DATABASE_URL`, the URL is missing or still a placeholder.

## Optional configuration

**Web search**: set `TAVILY_API_KEY` (free plan: 1,000 searches a month, no card). It adds a "Search the web" button to the message box. Without it the button is hidden.

**Google sign-in** — set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Authorized redirect URI:

```
{BETTER_AUTH_URL}/api/auth/callback/google
```

**Email (verification and password reset)** — set `RESEND_API_KEY` and `EMAIL_FROM`. With them set, new accounts must verify their email before they can sign in, which stops throwaway sign-ups from farming the Free allowance. Without them, verification is off and the forgot-password screen cannot send mail. Existing unverified users get a fresh link the next time they sign in.

**Pro billing** — set `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID`, and `STRIPE_WEBHOOK_SECRET`. Until those exist, billing is hidden and everyone is on Free.

Forward Stripe webhooks locally with:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

**Error monitoring**: set `SENTRY_DSN`. Server errors are reported without messages, cookies or IP addresses. Browser errors are not reported.

**Contact address**: set `SUPPORT_EMAIL` to show it on `/terms` and `/privacy`. Both pages are plain-language drafts that describe what the code does. Have a lawyer review them, and add your legal name, before you take payments.

The server checks its settings at startup and refuses to run if one is missing, malformed or half-configured (for example Stripe without its webhook secret).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run db:generate` | Write a migration after you change `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations from `drizzle/` |
| `npm run db:push` | Sync the schema without a migration (throwaway local DBs only) |
| `npm test` | Vitest. Database tests run when `DATABASE_URL` is set |
| `npm run db:studio` | Drizzle Studio |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route types, then TypeScript |
| `npm run build:e2e` | Production build with the fake settings in `e2e/test.env` |
| `npm run test:e2e` | Browser and security tests against that build. Model and email are faked. Set `CHROMIUM_PATH` or run `npx playwright install chromium` |

## How a message is handled

1. The browser posts to `POST /api/chat` with the thread id, the new user message only, and the selected model.
2. Hono checks the session, validates the message (16,000 characters max), the model allow-list, a burst limit of 10 messages a minute, and the daily allowance. The allowance check and increment are a single SQL statement, so parallel requests cannot overshoot it.
3. If web search is on, one Tavily search runs for the new message (20 a day per user). Its results go to the model with the message, and their links are saved with the reply. If it fails, the credit is refunded and nothing is stored.
4. The user turn is stored. History (last 40 messages) is read from Postgres, never from the request. `streamText` calls OpenRouter with a 4,096-token output cap.
5. Tokens stream back with the AI SDK UI protocol. `useChat` renders them.
6. When the stream ends, the assistant message is saved. Failed calls are not retried, because each try uses the shared free quota. If the model produced no text (provider error, early stop), the message credit is refunded.

Regenerate and edit resend an existing user message id. The thread rewinds to that turn, and the old turns are deleted only once the new reply has text, so a failed retry loses nothing.

Deleting an account deletes its Stripe customer first, which cancels any subscription. If Stripe refuses, the account is kept.

Rate limits for both the chat API and Better Auth (sign-in, sign-up, reset) live in the `rate_limit` table, so they hold across serverless instances.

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

## Security

`e2e/security.test.mjs` attacks a running production build: cross-account access, forged plans and Stripe events, limits under parallel requests, session theft, password guessing, cross-site requests, malformed input, script injection and open redirects. CI runs it on every pull request, and checks dependencies for known holes weekly. If you add an endpoint, add it to the sign-in and cross-account tests.

Sign-in limits are counted per IP address, read from `X-Forwarded-For`. Vercel sets that header itself. On any other host, make sure your proxy overwrites it, or attackers can fake it.

## API (signed-in unless noted)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Health check (public) |
| GET, POST | `/api/chats` | List (`?q=` title search, `?limit=`) / create threads |
| GET, PATCH, DELETE | `/api/chats/:id` | Load, rename or change model, delete |
| POST | `/api/chat` | Stream a reply |
| GET | `/api/models` | Catalog for the current plan |
| GET, PATCH | `/api/me` | Account, usage, default model |
| GET | `/api/me/export` | Every thread and message as JSON |
| * | `/api/auth/*` | Better Auth |
| POST | `/api/stripe/checkout` | Start Pro checkout |
| POST | `/api/stripe/portal` | Stripe customer portal |
| POST | `/api/stripe/webhook` | Stripe events |

## Deploy (Vercel)

1. Import the GitHub repo.
2. Set the same env vars as `.env.example` (use your production `BETTER_AUTH_URL` and Google redirect).
3. Connect a Postgres database to the Production environment only. Each production build runs the migrations first (see `vercel.json`), and stops if they fail.
4. Deploy. If you use Stripe, point its webhooks at `https://<your-domain>/api/stripe/webhook` and subscribe to `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted`.
5. To stay free: use Vercel Hobby (non-commercial use only) and the Neon Free plan, buy no OpenRouter credits, leave Tavily pay-as-you-go off, and add no payment card to any of them.
6. Turn on point-in-time recovery for the database (Neon and Supabase both offer it), and restore a copy once to check it works.
7. To see cost per user, sum `input_tokens` and `output_tokens` on `messages`.

**Database created with `db:push` before migrations existed?** `db:migrate` would try to recreate tables. Run `npm run db:push` once to add the new `rate_limit` table, then mark the baseline as applied:

```sql
create schema if not exists drizzle;
create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint);
insert into drizzle.__drizzle_migrations (hash, created_at) values ('<sha256 of drizzle/0000_init.sql>', <"when" from drizzle/meta/_journal.json>);
```

After that, use `db:migrate` for every schema change.

## License

Private project unless you add a license file.
