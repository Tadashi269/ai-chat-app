import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planForSubscription } from "@/lib/stripe";

const updated = "customer.subscription.updated";

describe("planForSubscription", () => {
  it("ignores events for a subscription the user no longer has", () => {
    assert.equal(planForSubscription("sub_new", "sub_old", "canceled", updated), null);
    assert.equal(
      planForSubscription("sub_new", "sub_old", "canceled", "customer.subscription.deleted"),
      null,
    );
  });

  it("keeps Pro while paid, trialing or retrying payment", () => {
    for (const status of ["active", "trialing", "past_due"] as const) {
      assert.equal(planForSubscription("sub_1", "sub_1", status, updated), "pro");
    }
  });

  it("drops to Free when unpaid, canceled or deleted", () => {
    assert.equal(planForSubscription("sub_1", "sub_1", "unpaid", updated), "free");
    assert.equal(planForSubscription("sub_1", "sub_1", "canceled", updated), "free");
    assert.equal(
      planForSubscription("sub_1", "sub_1", "active", "customer.subscription.deleted"),
      "free",
    );
  });

  it("waits on incomplete checkouts", () => {
    assert.equal(planForSubscription(null, "sub_1", "incomplete", updated), null);
  });
});
