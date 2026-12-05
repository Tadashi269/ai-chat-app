import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/session";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { billingConfigured, getStripe } from "@/lib/stripe";

export async function POST() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const stripe = getStripe();
  const priceId = process.env.STRIPE_PRO_PRICE_ID;
  if (!stripe || !billingConfigured()) {
    return NextResponse.json(
      { error: "Billing is not configured on this server." },
      { status: 503 },
    );
  }

  const db = getDb();
  const [row] = await db
    .select()
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);
  if (!row) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (row.plan === "pro") {
    // Prevents a second, double-billed subscription; changes go through the portal.
    return NextResponse.json(
      { error: "You are already on Pro. Use Manage billing to change it." },
      { status: 409 },
    );
  }

  let customerId = row.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: row.email,
      metadata: { userId: row.id },
    });
    customerId = customer.id;
    await db
      .update(user)
      .set({ stripeCustomerId: customerId, updatedAt: new Date() })
      .where(eq(user.id, row.id));
  }

  const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  const checkout = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/settings?checkout=success`,
    cancel_url: `${origin}/settings?checkout=cancel`,
    metadata: { userId: row.id },
  });

  return NextResponse.json({ url: checkout.url });
}
