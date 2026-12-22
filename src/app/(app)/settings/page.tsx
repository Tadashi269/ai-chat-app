"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AccountForms } from "@/components/account-forms";
import type { CatalogModel, Plan } from "@/lib/models";

type Me = {
  email: string;
  plan: Plan;
  defaultModel: string;
  billingConfigured: boolean;
  hasPassword: boolean;
  emailConfigured: boolean;
  usage: { used: number; limit: number };
};

export default function SettingsPage() {
  const router = useRouter();
  const checkoutFlag = useSearchParams().get("checkout");
  const [me, setMe] = useState<Me | null>(null);
  const [models, setModels] = useState<CatalogModel[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [meRes, modelsRes] = await Promise.all([fetch("/api/me"), fetch("/api/models")]);
      if (!meRes.ok || !modelsRes.ok) throw new Error();
      setMe(await meRes.json());
      setModels((await modelsRes.json()).models);
    } catch {
      setError("Could not load your settings. Check your connection and reload.");
    }
  }, []);

  useEffect(() => {
    void (async () => load())();
  }, [load]);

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
    <div className="mx-auto w-full max-w-[52ch] px-4 py-10 md:px-8">
      <h1 className="text-[28px] font-medium leading-[1.15] text-[var(--ink)]">
        Settings
      </h1>
      {error && (
        <p
          role="alert"
          className="mt-4 bg-[var(--danger-bg)] px-3 py-2.5 text-[14px] text-[var(--danger-ink)]"
        >
          {error}
        </p>
      )}
      {!me ? (
        !error && (
          <p role="status" className="mt-4 text-[15px] text-[var(--muted)]">
            Loading settings
          </p>
        )
      ) : (
        <div className="mt-7 flex flex-col gap-7">
          {checkoutFlag === "success" && (
            <p className="text-[15px] text-[var(--ink)]">
              Checkout finished. Plan updates after Stripe confirms.
            </p>
          )}
          <section>
            <h2 className="text-[17px] font-medium text-[var(--ink)]">Plan and usage</h2>
            <p className="mt-1.5 text-[16px]">{me.email}</p>
            <p className="tabular mt-1 text-[14px] text-[var(--muted)]">
              {me.plan === "pro" ? "Pro" : "Free"} plan, {me.usage.used} of{" "}
              {me.usage.limit} messages used today
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-[var(--ink)]">
              Default model
            </h2>
            <select
              aria-label="Default model"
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
            <h2 className="text-[17px] font-medium text-[var(--ink)]">Billing</h2>
            <p className="mt-1.5 text-[15px] leading-7 text-[var(--muted)]">
              Pro adds the stronger models and raises the daily allowance
              to 500 messages. Free is twenty messages a day on the fast
              models.
            </p>
            <div className="mt-3 flex gap-2.5">
              {me.plan !== "pro" && (
                <button
                  type="button"
                  disabled={busy || !me.billingConfigured}
                  onClick={() => void checkout()}
                  className="btn min-h-11 bg-[var(--accent)] px-4 text-[13px] text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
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
              <p className="mt-2.5 text-[14px] text-[var(--muted)]">
                Stripe is not configured on this server yet.
              </p>
            )}
          </section>
          <AccountForms
            email={me.email}
            hasPassword={me.hasPassword}
            emailConfigured={me.emailConfigured}
            onEmailChanged={() => {
              void load();
              router.refresh();
            }}
          />
        </div>
      )}
    </div>
  );
}
