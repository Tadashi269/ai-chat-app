# Orbit — AI Chat App

Streaming chat on **Next.js**, API on **Hono**, models via **OpenRouter**, accounts via **Better Auth**, plans via **Stripe**.

## Setup

```bash
cp .env.example .env.local
# set DATABASE_URL, OPENROUTER_API_KEY, BETTER_AUTH_SECRET, BETTER_AUTH_URL
npm install
npm run db:push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and register.

- Google: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, callback `{BETTER_AUTH_URL}/api/auth/callback/google`
- Pro billing: Stripe keys + `STRIPE_PRO_PRICE_ID`
- Password reset: `RESEND_API_KEY`

## Plans

- **Free** — 20 messages/day, fast models
- **Pro** — no daily cap, full catalog
