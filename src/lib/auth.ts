import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { DEFAULT_MODEL } from "@/lib/models";
import { consume } from "@/lib/rate-limit";
import { deleteStripeCustomer } from "@/lib/stripe";

// Without Resend we cannot send mail, so verification stays off (local dev).
const emailEnabled = Boolean(process.env.RESEND_API_KEY);

async function sendEmail(to: string, subject: string, text: string) {
  const { Resend } = await import("resend");
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM ?? "Orbit <noreply@localhost>",
    to,
    subject,
    text,
  });
  if (error) throw new Error(`Email send failed: ${error.message}`);
}

const googleId = process.env.GOOGLE_CLIENT_ID;
const googleSecret = process.env.GOOGLE_CLIENT_SECRET;

export const auth = betterAuth({
  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // A reset is often a response to a break-in, so it signs the intruder out too.
    revokeSessionsOnPasswordReset: true,
    requireEmailVerification: emailEnabled,
    sendResetPassword: emailEnabled
      ? ({ user, url }) =>
          sendEmail(user.email, "Reset your Orbit password", `Reset your password: ${url}`)
      : undefined,
  },
  emailVerification: emailEnabled
    ? {
        sendOnSignUp: true,
        sendOnSignIn: true,
        autoSignInAfterVerification: true,
        sendVerificationEmail: ({ user, url }) =>
          sendEmail(user.email, "Verify your Orbit email", `Confirm your email address: ${url}`),
      }
    : undefined,
  // Postgres-backed so limits hold across serverless instances.
  rateLimit: {
    customStorage: { consume: (key, rule) => consume(`auth:${key}`, rule) },
  },
  socialProviders:
    googleId && googleSecret
      ? {
          google: {
            clientId: googleId,
            clientSecret: googleSecret,
          },
        }
      : undefined,
  user: {
    changeEmail: {
      enabled: true,
      updateEmailWithoutVerification: !emailEnabled,
    },
    deleteUser: {
      enabled: true,
      // Throws on failure, which keeps the account: never delete it while still billing.
      beforeDelete: async ({ id }) => {
        const [row] = await getDb()
          .select({ customerId: schema.user.stripeCustomerId })
          .from(schema.user)
          .where(eq(schema.user.id, id));
        if (row?.customerId) await deleteStripeCustomer(row.customerId);
      },
    },
    additionalFields: {
      plan: {
        type: "string",
        defaultValue: "free",
        input: false,
      },
      stripeCustomerId: {
        type: "string",
        required: false,
        input: false,
      },
      stripeSubscriptionId: {
        type: "string",
        required: false,
        input: false,
      },
      defaultModel: {
        type: "string",
        defaultValue: DEFAULT_MODEL,
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
  },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
