import * as Sentry from "@sentry/nextjs";
import { checkEnv } from "@/lib/env";
import { scrub } from "@/lib/log";

export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  checkEnv();
  if (!process.env.SENTRY_DSN) return;
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    // Conversations, cookies and IPs stay out of error reports.
    beforeSend(event) {
      event.request = { method: event.request?.method, url: event.request?.url?.split("?")[0] };
      delete event.user;
      delete event.extra;
      for (const value of event.exception?.values ?? []) {
        if (value.value) value.value = scrub(value.value);
      }
      return event;
    },
  });
}

export const onRequestError = Sentry.captureRequestError;
