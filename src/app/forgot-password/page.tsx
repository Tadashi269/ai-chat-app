"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await authClient.requestPasswordReset({
        email,
        redirectTo: "/reset-password",
      });
      if (result.error) throw new Error(result.error.message);
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send a reset email. Resend may not be configured.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="title">
        Forgot password
      </h1>
      {sent ? (
        <p className="mt-2.5 text-[15px] leading-7 text-[var(--muted)]">
          If that email exists, a reset link is on its way.
        </p>
      ) : (
        <form className="mt-7 flex flex-col gap-3.5" onSubmit={onSubmit}>
          {error && (
            <p role="alert" className="alert">
              {error}
            </p>
          )}
          <label htmlFor="email" className="text-[14px] text-[var(--ink)]">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
          <button
            type="submit"
            disabled={busy}
            className="btn btn-primary"
          >
            {busy ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
      <p className="mt-6 text-[14px]">
        <Link href="/login" className="link">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
