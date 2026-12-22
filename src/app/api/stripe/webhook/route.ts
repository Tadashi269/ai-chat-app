import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { getStripe, planForSubscription } from "@/lib/stripe";

export const runtime = "nodejs";

async function setPlan(
  userId: string,
  plan: "free" | "pro",
  subscriptionId?: string | null,
) {
  const db = getDb();
  await db
    .update(user)
    .set({
      plan,
      stripeSubscriptionId: subscriptionId ?? null,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));
}

export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    return NextResponse.json(
      { error: "Webhook is not configured." },
      { status: 503 },
    );
  }

  const body = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const userId = session.metadata?.userId;
    const subscriptionId =
      typeof session.subscription === "string" ? session.subscription : null;
    if (userId && session.mode === "subscription") {
      await setPlan(userId, "pro", subscriptionId);
    }
  }

  if (
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const sub = event.data.object;
    const customerId =
      typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const db = getDb();
    const [row] = await db
      .select({ id: user.id, subscriptionId: user.stripeSubscriptionId })
      .from(user)
      .where(eq(user.stripeCustomerId, customerId))
      .limit(1);
    const plan = planForSubscription(row?.subscriptionId ?? null, sub.id, sub.status, event.type);
    if (row && plan) await setPlan(row.id, plan, sub.id);
  }

  return NextResponse.json({ received: true });
}
