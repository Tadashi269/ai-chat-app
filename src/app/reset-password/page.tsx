"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const token = new URLSearchParams(window.location.search).get("token");
      if (!token) throw new Error("This link is incomplete. Request a new one.");
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (result.error) throw new Error(result.error.message);
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="title">
        New password
      </h1>
      <form className="mt-7 flex flex-col gap-3.5" onSubmit={onSubmit}>
        {error && (
          <p role="alert" className="alert">
            {error}
          </p>
        )}
        <label htmlFor="password" className="text-[14px] text-[var(--ink)]">
          Password
        </label>
        <input
          id="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field"
        />
        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary"
        >
          {busy ? "Saving…" : "Save password"}
        </button>
      </form>
      <p className="mt-6 text-[14px]">
        <Link href="/login" className="link">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
