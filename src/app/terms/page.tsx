import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { billingConfigured } from "@/lib/stripe";
import { FREE_DAILY_LIMIT, PRO_DAILY_LIMIT } from "@/lib/models";

export const metadata: Metadata = { title: "Terms of use, Orbit" };
export const dynamic = "force-dynamic";

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <h2>Replies can be wrong</h2>
      <p>Orbit sends your messages to AI models and shows what they return. Replies can be inaccurate or out of date. Check anything important, and do not rely on them for medical, legal or financial decisions.</p>
      <h2>Your account</h2>
      <p>Keep your password private. You are responsible for what happens under your account. You keep the rights you have in what you write.</p>
      <h2>What is not allowed</h2>
      <ul>
        <li>Breaking the law, or helping someone else to.</li>
        <li>Getting around limits, sharing or reselling access, or using many accounts to gain extra free messages.</li>
        <li>Attacking the service or trying to reach other people&apos;s data.</li>
        <li>Breaking the usage rules of the company behind the model you use.</li>
      </ul>
      <p>We may suspend an account that does these things.</p>
      <h2>Plans</h2>
      <p>You get {FREE_DAILY_LIMIT} messages a day at no charge, counted by UTC day.{billingConfigured() && ` Pro allows ${PRO_DAILY_LIMIT}. It is a subscription that renews until you cancel it in Settings. Deleting your account cancels it at once.`}</p>
      <h2>Changes and availability</h2>
      <p>Models and features can change, and the service can be interrupted. It is provided as it is, to the extent the law allows.</p>
    </LegalPage>
  );
}
