"use client";

import { useState } from "react";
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
        className="field min-h-11 px-3 text-[16px]"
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
    <details className="border-b border-[var(--border)]">
      <summary className="min-h-11 cursor-pointer py-2.5 text-[15px] leading-6">{title}</summary>
      <form
        className="flex flex-col gap-3.5 pb-5 pt-1.5"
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
          className="btn min-h-11 self-start border border-[var(--field-edge)] px-4 text-[14px] hover:bg-[var(--surface)] active:bg-[var(--border)]"
        >
          {submit}
        </button>
        {result.error && (
          <p
            role="alert"
            className="bg-[var(--danger-bg)] px-3 py-2.5 text-[14px] text-[var(--danger-ink)]"
          >
            {result.error}
          </p>
        )}
        {result.done && (
          <p role="status" className="text-[14px] text-[var(--ink)]">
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
      <h2 className="text-[17px] font-medium text-[var(--ink)]">Your account</h2>
      <div className="mt-1.5">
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
      </div>
      <a
        href="/api/me/export"
        download
        className="mt-3.5 inline-flex min-h-11 items-center text-[15px] underline"
      >
        Download my data
      </a>
    </section>
  );
}
