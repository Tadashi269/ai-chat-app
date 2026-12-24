import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy policy, Orbit" };
// SUPPORT_EMAIL is read per request, not baked in at build time.
export const dynamic = "force-dynamic";

// Keep this in step with the code: schema.ts for what is stored, README for the services used.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <h2>What we store</h2>
      <ul>
        <li>Your email address, a display name, and a one-way hash of your password. If you sign in with Google, the account details and tokens Google gives us instead.</li>
        <li>Your threads: titles, messages, replies, the model used and how many tokens each reply took.</li>
        <li>For each signed-in device, its IP address and browser description. IP addresses are also counted briefly to limit repeated sign-in attempts.</li>
        <li>How many messages you send each day.</li>
        <li>If you subscribe, your Stripe customer and subscription numbers. Card details go to Stripe and never reach us.</li>
      </ul>
      <h2>Who receives it</h2>
      <ul>
        <li>OpenRouter, and through it the company running the free model it picks, receives your message and the recent messages in that thread so it can reply. Companies that offer free models may keep what you send and use it to improve their models, so do not send anything private.</li>
        <li>If you turn on web search, Tavily receives the message you send so it can search for it. It is not told who you are.</li>
        <li>Stripe handles payments, and Resend delivers account emails.</li>
        <li>Our hosting, database and error-monitoring providers process data for us. Error reports leave out your messages.</li>
      </ul>
      <p>We do not sell your data or show advertising.</p>
      <h2>Cookies</h2>
      <p>One cookie keeps you signed in. Your light or dark setting is kept in your browser. There are no tracking cookies.</p>
      <h2>Your choices</h2>
      <p>In Settings you can download everything in your threads, change your email, or delete your account. Deleting removes your account and threads from the live database at once. Copies can remain in database backups until those expire.</p>
    </LegalPage>
  );
}
