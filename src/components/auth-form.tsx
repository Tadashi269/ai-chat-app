"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { safeNext } from "@/lib/safe-next";

type Mode = "login" | "register";

export function AuthForm({
  mode,
  googleEnabled,
}: {
  mode: Mode;
  googleEnabled: boolean;
}) {
  const router = useRouter();
  const search = useSearchParams();
  const next = safeNext(search.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (mode === "register" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "register") {
        const result = await authClient.signUp.email({
          email,
          password,
          name: email.split("@")[0] ?? "user",
          callbackURL: next,
        });
        if (result.error) throw new Error(result.error.message);
        // No session token means the server requires email verification first.
        if (!result.data?.token) {
          setNotice(`Check ${email} for a link to verify your address, then sign in.`);
          return;
        }
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) throw new Error(result.error.message);
      }
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    await authClient.signIn.social({
      provider: "google",
      callbackURL: next,
    });
  }

  return (
    <div>
      <h1 className="title">
        {mode === "login" ? "Sign in" : "Create account"}
      </h1>
      <p className="mt-2.5 text-[15px] leading-7 text-[var(--muted)]">
        {mode === "login"
          ? "Your threads are where you left them."
          : "Free to use. Pick a password of eight characters or more."}
      </p>

      <form className="mt-7 flex flex-col gap-3.5" onSubmit={onSubmit}>
        {notice && (
          <p
            role="status"
            aria-live="polite"
            className="notice"
          >
            {notice}
          </p>
        )}
        {error && (
          <p
            role="alert"
            aria-live="polite"
            className="alert"
          >
            {error}
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-[14px] text-[var(--ink)]">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-[14px] text-[var(--ink)]">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field"
          />
        </div>
        {mode === "register" && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm" className="text-[14px] text-[var(--ink)]">
              Confirm password
            </label>
            <input
              id="confirm"
              name="confirm"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="field"
            />
          </div>
        )}
        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary mt-1.5"
        >
          {busy ? "Working…" : mode === "login" ? "Sign in" : "Register"}
        </button>
      </form>

      {googleEnabled && (
        <button
          type="button"
          onClick={() => void google()}
          className="btn btn-plain mt-2.5 w-full"
        >
          Continue with Google
        </button>
      )}

      <p className="mt-6 text-[14px] text-[var(--muted)]">
        {mode === "login" ? (
          <>
            No account?{" "}
            <Link href="/register" className="link">
              Register
            </Link>
            <Link href="/forgot-password" className="ml-3.5 link">
              Forgot password
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="link">
              Sign in
            </Link>
          </>
        )}
      </p>
      <p className="mt-3.5 text-[14px] leading-6 text-[var(--muted)]">
        {mode === "register" ? "By registering you accept the " : "Read the "}
        <Link href="/terms" className="link">
          terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="link">
          privacy policy
        </Link>
        .
      </p>
    </div>
  );
}
