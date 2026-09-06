"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { authClient } from "@/lib/auth-client";
import type { Plan } from "@/lib/models";

export type ChatListItem = {
  id: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
};

type ChatSidebarProps = {
  email: string;
  plan: Plan;
};

function normalizeChats(
  chats: {
    id: string;
    title: string;
    model: string;
    createdAt: string | Date;
    updatedAt: string | Date;
  }[],
): ChatListItem[] {
  return chats.map((c) => ({
    ...c,
    createdAt: String(c.createdAt),
    updatedAt: String(c.updatedAt),
  }));
}

export function ChatSidebar({ email, plan }: ChatSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [chats, setChats] = useState<ChatListItem[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/chats", { credentials: "include" });
    if (!res.ok) return;
    const data = await res.json();
    setChats(normalizeChats(data.chats));
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const res = await fetch("/api/chats", { credentials: "include" });
      if (!res.ok || cancelled) return;
      const data = await res.json();
      if (!cancelled) setChats(normalizeChats(data.chats));
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    const onRefresh = () => {
      void refresh();
    };
    window.addEventListener("orbit:chats-changed", onRefresh);
    return () => window.removeEventListener("orbit:chats-changed", onRefresh);
  }, [refresh]);

  async function createChat() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/chats", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "Could not open a thread.");
      }
      const data = await res.json();
      await refresh();
      router.push(`/chat/${data.chat.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open a thread.");
    } finally {
      setCreating(false);
    }
  }

  async function deleteChat(id: string) {
    if (pendingDelete !== id) {
      setPendingDelete(id);
      return;
    }

    const res = await fetch(`/api/chats/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    setPendingDelete(null);
    if (!res.ok) return;
    await refresh();
    if (pathname === `/chat/${id}`) {
      router.push("/");
    }
  }

  async function signOut() {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="flex h-full w-[15.5rem] shrink-0 flex-col bg-[var(--sidebar)]">
      <div className="flex items-center justify-between gap-2.5 px-3.5 py-3.5">
        <Link
          href="/"
          className="font-mono text-[15px] font-medium tracking-tight text-[var(--ink)]"
        >
          Orbit
        </Link>
        <button
          type="button"
          onClick={() => void createChat()}
          disabled={creating}
          aria-busy={creating}
          className="btn min-h-11 bg-[var(--accent)] px-3 font-mono text-[12px] text-[var(--on-accent)] hover:bg-[var(--accent-hover)] active:bg-black"
        >
          {creating ? "Opening…" : "New"}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-2">
        {error && (
          <p
            role="alert"
            aria-live="polite"
            className="mb-2.5 bg-[var(--danger-bg)] px-2.5 py-2 font-mono text-[12px] text-[var(--danger-ink)]"
          >
            {error}
          </p>
        )}
        {chats.length === 0 ? (
          <div className="px-2.5 py-10">
            <p className="text-[13px] leading-6 text-[var(--muted)]">
              No threads yet.
            </p>
            <button
              type="button"
              onClick={() => void createChat()}
              disabled={creating}
              className="btn mt-2.5 min-h-11 border border-[var(--border)] px-3 text-[13px] text-[var(--ink)] hover:bg-[var(--surface)] active:bg-[var(--border)]"
            >
              Open the first one
            </button>
          </div>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {chats.map((chat) => {
              const active = pathname === `/chat/${chat.id}`;
              return (
                <li key={chat.id} className="group relative">
                  <Link
                    href={`/chat/${chat.id}`}
                    className={`block min-h-11 truncate py-2.5 pl-2.5 pr-10 text-[13px] leading-5 ${
                      active
                        ? "bg-[var(--surface)] text-[var(--ink)]"
                        : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)] active:bg-[var(--border)]"
                    }`}
                  >
                    {chat.title}
                  </Link>
                  <button
                    type="button"
                    aria-label={
                      pendingDelete === chat.id
                        ? `Confirm delete ${chat.title}`
                        : `Delete ${chat.title}`
                    }
                    onClick={() => void deleteChat(chat.id)}
                    onBlur={() => {
                      if (pendingDelete === chat.id) setPendingDelete(null);
                    }}
                    className="btn absolute right-1 top-1/2 min-h-8 min-w-8 -translate-y-1/2 font-mono text-[11px] text-[var(--muted)] opacity-0 hover:text-[var(--ink)] active:text-[var(--ink)] group-hover:opacity-100 group-focus-within:opacity-100"
                  >
                    {pendingDelete === chat.id ? "Yes" : "×"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      <div className="flex flex-col gap-2 px-3.5 py-3">
        <div className="min-w-0">
          <p className="truncate font-mono text-[11px] text-[var(--ink)]">
            {email}
          </p>
          <p className="font-mono text-[11px] text-[var(--muted)]">{plan}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/settings"
            className={`font-mono text-[11px] ${
              pathname === "/settings"
                ? "text-[var(--ink)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Settings
          </Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => void signOut()}
              className="btn min-h-11 border border-[var(--border)] px-2.5 font-mono text-[11px] text-[var(--muted)] hover:text-[var(--ink)] active:bg-[var(--surface)]"
            >
              Out
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
