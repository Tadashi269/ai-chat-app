import * as Sentry from "@sentry/nextjs";

/** Database errors append the bound values, which can be a user's messages. */
export function scrub(message: string) {
  return message.split("\nparams:")[0].slice(0, 500);
}

/**
 * Logs an error without its payload. Provider and database errors carry the
 * whole request, so logging the object would write conversations to the logs.
 */
export function logError(scope: string, error: unknown) {
  const { name, message, statusCode, stack } = error as Error & { statusCode?: number };
  console.error(`[${scope}]`, {
    name,
    message: scrub(message ?? String(error)),
    statusCode,
    at: stack?.split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 6),
  });
  Sentry.captureException(error, { tags: { scope } });
}
