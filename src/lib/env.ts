import { z } from "zod";

const optional = z.string().optional();

const schema = z
  .object({
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "must be a postgres:// URL"),
    OPENROUTER_API_KEY: z.string().min(20, "must be a real OpenRouter key"),
    BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
    BETTER_AUTH_URL: z.url("must be the app's full URL"),
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    STRIPE_SECRET_KEY: optional,
    STRIPE_WEBHOOK_SECRET: optional,
    STRIPE_PRO_PRICE_ID: optional,
    RESEND_API_KEY: optional,
    EMAIL_FROM: optional,
    TAVILY_API_KEY: optional,
  })
  .superRefine((env, ctx) => {
    // Half-configured is worse than off: checkout without the webhook takes money and never grants Pro.
    const groups = [
      ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
      ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRO_PRICE_ID"],
    ] as const;
    for (const group of groups) {
      const missing = group.filter((key) => !env[key]);
      if (missing.length > 0 && missing.length < group.length) {
        ctx.addIssue({ code: "custom", path: [missing.join(", ")], message: `set all of ${group.join(", ")} or none` });
      }
    }
    if (env.RESEND_API_KEY && !env.EMAIL_FROM) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: "is required with RESEND_API_KEY" });
    }
  });

/** Throws one readable error naming every bad setting. Never prints values. */
export function checkEnv(env: Record<string, string | undefined> = process.env) {
  const result = schema.safeParse(env);
  if (result.success) return;
  const lines = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
  throw new Error(`Orbit cannot start. Fix these environment variables:\n${lines.join("\n")}`);
}
