"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { authClient } from "@/lib/auth-client";

type Result = { error?: string; done?: string };

function Field({
  label,
  name,
  ...input
}: { label: string; name: string } & React.ComponentProps<"input">) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-[14px] text-[var(--ink)]">
        {label}
      </label>
      <input
        id={name}
        name={name}
        required
        className="field"
        {...input}
      />
    </div>
  );
}

/** One collapsed form: runs `action` and shows what came back. */
function AccountForm({
  title,
  submit,
  action,
  children,
}: {
  title: string;
  submit: string;
  action: (form: FormData) => Promise<Result>;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>({});

  return (
    <details className="group border-b border-[var(--border)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-5 text-[15px] hover:bg-[var(--surface)] focus-visible:-outline-offset-2">
        {title}
        <span className="text-[var(--muted)] group-open:rotate-90">
          <Icon name="chevron" size={16} />
        </span>
      </summary>
      <form
        className="flex flex-col gap-3.5 px-5 pb-5 pt-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          setBusy(true);
          setResult({});
          const next = await action(new FormData(form)).catch(() => ({
            error: "Could not reach the server. Try again.",
          }));
          setResult(next);
          setBusy(false);
          if (!("error" in next)) form.reset();
        }}
      >
        {children}
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="btn btn-plain self-start"
        >
          {submit}
        </button>
        {result.error && (
          <p
            role="alert"
            className="alert"
          >
            {result.error}
          </p>
        )}
        {result.done && (
          <p role="status" className="notice">
            {result.done}
          </p>
        )}
      </form>
    </details>
  );
}

export function AccountForms({
  email,
  hasPassword,
  emailConfigured,
  onEmailChanged,
}: {
  email: string;
  hasPassword: boolean;
  emailConfigured: boolean;
  onEmailChanged: () => void;
}) {
  return (
    <section>
      <h2 className="text-[17px] font-semibold">Your account</h2>
      <div className="panel mt-3 overflow-hidden">
        {hasPassword && (
          <AccountForm
            title="Change password"
            submit="Change password"
            action={async (form) => {
              const { error } = await authClient.changePassword({
                currentPassword: String(form.get("current-password")),
                newPassword: String(form.get("new-password")),
                revokeOtherSessions: true,
              });
              if (error) return { error: error.message ?? "Could not change your password." };
              return { done: "Password changed. Other devices are signed out." };
            }}
          >
            <Field
              label="Current password"
              name="current-password"
              type="password"
              autoComplete="current-password"
            />
            <Field
              label="New password, 8 characters or more"
              name="new-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
            />
          </AccountForm>
        )}

        <AccountForm
          title="Change email"
          submit="Change email"
          action={async (form) => {
            const newEmail = String(form.get("new-email"));
            const { error } = await authClient.changeEmail({ newEmail, callbackURL: "/settings" });
            if (error) return { error: error.message ?? "Could not change your email." };
            onEmailChanged();
            return {
              done: emailConfigured
                ? `Open the link we sent to ${newEmail} to finish the change.`
                : // Same answer whether or not the address is taken, so it cannot be used to probe.
                  "If that address is free, it is now your sign-in email.",
            };
          }}
        >
          <Field label="New email" name="new-email" type="email" autoComplete="email" />
        </AccountForm>

        <AccountForm
          title="Delete account"
          submit="Delete my account"
          action={async (form) => {
            const { error } = await authClient.deleteUser(
              hasPassword ? { password: String(form.get("delete-password")) } : {},
            );
            if (error) {
              return {
                error:
                  error.code === "SESSION_EXPIRED"
                    ? "Sign out and back in, then delete your account within a day."
                    : (error.message ?? "Could not delete your account. Nothing was removed."),
              };
            }
            // A full load drops every cached thread from memory.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.href = "/login";
            return {};
          }}
        >
          <p className="text-[14px] leading-6 text-[var(--muted)]">
            This removes your account and every thread, and cancels Pro right away. It cannot be
            undone. Download your data first if you want a copy.
          </p>
          <Field
            label={`Type ${email} to confirm`}
            name="confirm-email"
            type="text"
            autoComplete="off"
            pattern={email.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&")}
            title="Must match your email exactly"
          />
          {hasPassword && (
            <Field
              label="Password"
              name="delete-password"
              type="password"
              autoComplete="current-password"
            />
          )}
        </AccountForm>
        <a
          href="/api/me/export"
          download
          className="flex min-h-12 items-center px-5 text-[15px] hover:bg-[var(--surface)] focus-visible:-outline-offset-2"
        >
          Download my data
        </a>
      </div>
    </section>
  );
}
