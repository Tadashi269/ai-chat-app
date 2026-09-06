"use client";

import Link from "next/link";
import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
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
    <div className="flex min-h-dvh flex-col bg-[var(--bg)]">
      <header className="flex items-center justify-between px-6 py-4">
        <span className="font-mono text-[15px] text-[var(--ink)]">Orbit</span>
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center px-6 pb-16">
        <div className="mx-auto w-full max-w-[24rem]">
          <h1 className="text-[28px] font-medium text-[var(--ink)]">
            Forgot password
          </h1>
          {sent ? (
            <p className="mt-2.5 text-[15px] leading-7 text-[var(--muted)]">
              If that email exists, a reset link is on its way.
            </p>
          ) : (
            <form className="mt-7 flex flex-col gap-3.5" onSubmit={onSubmit}>
              {error && (
                <p role="alert" className="bg-[var(--danger-bg)] px-3 py-2.5 text-[14px] text-[var(--danger-ink)]">
                  {error}
                </p>
              )}
              <label htmlFor="email" className="font-mono text-[12px] text-[var(--muted)]">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 border border-[var(--border)] bg-[var(--panel)] px-3 text-[16px]"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn min-h-11 bg-[var(--accent)] text-[14px] text-[var(--on-accent)] hover:bg-[var(--accent-hover)] active:bg-black"
              >
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}
          <p className="mt-6 text-[14px]">
            <Link href="/login" className="underline">
              Back to sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
