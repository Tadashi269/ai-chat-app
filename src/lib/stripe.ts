import Stripe from "stripe";

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export function billingConfigured() {
  return Boolean(
    process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRO_PRICE_ID,
  );
}

/**
 * Plan to apply for a subscription event, or null to ignore it.
 * Events about a subscription other than the user's current one (an old,
 * replaced subscription) must not downgrade them.
 */
export function planForSubscription(
  currentSubscriptionId: string | null,
  eventSubscriptionId: string,
  status: Stripe.Subscription.Status,
  eventType: string,
): "free" | "pro" | null {
  if (currentSubscriptionId && currentSubscriptionId !== eventSubscriptionId) {
    return null;
  }
  if (eventType === "customer.subscription.deleted") return "free";
  // past_due keeps access while Stripe retries the card; unpaid/canceled lose it.
  return status === "active" || status === "trialing" || status === "past_due"
    ? "pro"
    : status === "incomplete"
      ? null
      : "free";
}

/** Deletes the Stripe customer, which also cancels their subscriptions at once. */
export async function deleteStripeCustomer(customerId: string) {
  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe is not configured; cannot cancel billing.");
  try {
    await stripe.customers.del(customerId);
  } catch (error) {
    const gone =
      error instanceof Stripe.errors.StripeError && error.code === "resource_missing";
    if (!gone) throw error;
  }
}
