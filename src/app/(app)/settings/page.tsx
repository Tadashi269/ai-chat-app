"use client";

import { useEffect, useState } from "react";
import type { CatalogModel, Plan } from "@/lib/models";

type Me = {
  email: string;
  plan: Plan;
  defaultModel: string;
  billingConfigured: boolean;
  usage: { used: number; limit: number | null };
};

export default function SettingsPage() {
  const [checkoutFlag, setCheckoutFlag] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [models, setModels] = useState<CatalogModel[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCheckoutFlag(new URLSearchParams(window.location.search).get("checkout"));
    void (async () => {
      const [meRes, modelsRes] = await Promise.all([
        fetch("/api/me", { credentials: "include" }),
        fetch("/api/models", { credentials: "include" }),
      ]);
      if (meRes.ok) setMe(await meRes.json());
      if (modelsRes.ok) {
        const data = await modelsRes.json();
        setModels(data.models);
      }
    })();
  }, []);

  async function saveDefault(model: string) {
    const res = await fetch("/api/me", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ defaultModel: model }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Could not save default model.");
      return;
    }
    setMe((prev) => (prev ? { ...prev, defaultModel: model } : prev));
  }

  async function checkout() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Checkout failed.");
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed.");
      setBusy(false);
    }
  }

  async function portal() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Portal failed.");
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Portal failed.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[52ch] px-8 py-10">
      <h1 className="text-[28px] font-medium leading-[1.15] text-[var(--ink)]">
        Settings
      </h1>
      {!me ? (
        <p className="mt-4 text-[15px] text-[var(--muted)]">Loading…</p>
      ) : (
        <div className="mt-7 flex flex-col gap-7">
          {checkoutFlag === "success" && (
            <p className="font-mono text-[13px] text-[var(--ink)]">
              Checkout finished. Plan updates after Stripe confirms.
            </p>
          )}
          {error && (
            <p role="alert" className="bg-[var(--danger-bg)] px-3 py-2.5 text-[14px] text-[var(--danger-ink)]">
              {error}
            </p>
          )}
          <section>
            <h2 className="font-mono text-[12px] text-[var(--muted)]">Account</h2>
            <p className="mt-1.5 text-[16px]">{me.email}</p>
            <p className="mt-1 font-mono text-[12px] text-[var(--muted)]">
              plan {me.plan}
              {me.usage.limit != null
                ? ` · ${me.usage.used}/${me.usage.limit} messages today`
                : " · no daily cap"}
            </p>
          </section>
          <section>
            <h2 className="font-mono text-[12px] text-[var(--muted)]">
              Default model
            </h2>
            <select
              value={me.defaultModel}
              onChange={(e) => void saveDefault(e.target.value)}
              className="mt-2 min-h-11 border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[13px]"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </section>
          <section>
            <h2 className="font-mono text-[12px] text-[var(--muted)]">Billing</h2>
            <p className="mt-1.5 text-[15px] leading-7 text-[var(--muted)]">
              Pro unlocks the stronger models and raises the daily allowance
              to 500 messages. Free is twenty messages a day on the fast
              models.
            </p>
            <div className="mt-3 flex gap-2.5">
              {me.plan !== "pro" && (
                <button
                  type="button"
                  disabled={busy || !me.billingConfigured}
                  onClick={() => void checkout()}
                  className="btn min-h-11 bg-[var(--accent)] px-4 text-[13px] text-[var(--on-accent)] hover:bg-[var(--accent-hover)] active:bg-black disabled:opacity-45"
                >
                  Upgrade to Pro
                </button>
              )}
              {me.plan === "pro" && (
                <button
                  type="button"
                  disabled={busy || !me.billingConfigured}
                  onClick={() => void portal()}
                  className="btn min-h-11 border border-[var(--border)] px-4 text-[13px] hover:bg-[var(--surface)] active:bg-[var(--border)]"
                >
                  Manage billing
                </button>
              )}
            </div>
            {!me.billingConfigured && (
              <p className="mt-2.5 font-mono text-[12px] text-[var(--muted)]">
                Stripe is not configured on this server yet.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
