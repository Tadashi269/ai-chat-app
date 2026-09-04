"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

export type ChatListItem = {
  id: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
};

type ChatSidebarProps = {
  initialChats?: ChatListItem[];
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

export function ChatSidebar({ initialChats = [] }: ChatSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [chats, setChats] = useState<ChatListItem[]>(initialChats);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        throw new Error(payload?.error ?? "Failed to create chat");
      }
      const data = await res.json();
      await refresh();
      router.push(`/chat/${data.chat.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create chat");
    } finally {
      setCreating(false);
    }
  }

  async function deleteChat(id: string) {
    const res = await fetch(`/api/chats/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) return;
    await refresh();
    if (pathname === `/chat/${id}`) {
      router.push("/");
    }
  }

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--sidebar)]/90 backdrop-blur-sm">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-4">
        <Link
          href="/"
          className="font-[family-name:var(--font-display)] text-xl tracking-tight text-[var(--ink)]"
        >
          Orbit
        </Link>
        <button
          type="button"
          onClick={() => void createChat()}
          disabled={creating}
          className="rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
        >
          {creating ? "…" : "New"}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-2">
        {error && (
          <p className="mb-2 rounded-md bg-[var(--danger-bg)] px-2 py-2 text-xs text-[var(--danger-ink)] ring-1 ring-[var(--danger-ring)]">
            {error}
          </p>
        )}
        {chats.length === 0 ? (
          <p className="px-2 py-8 text-center text-sm text-[var(--muted)]">
            No chats yet
          </p>
        ) : (
          <ul className="space-y-0.5">
            {chats.map((chat) => {
              const active = pathname === `/chat/${chat.id}`;
              return (
                <li key={chat.id} className="group relative">
                  <Link
                    href={`/chat/${chat.id}`}
                    className={`block truncate rounded-md px-3 py-2 pr-8 text-sm transition ${
                      active
                        ? "bg-[var(--surface)] text-[var(--ink)]"
                        : "text-[var(--muted)] hover:bg-[var(--surface)]/70 hover:text-[var(--ink)]"
                    }`}
                  >
                    {chat.title}
                  </Link>
                  <button
                    type="button"
                    aria-label="Delete chat"
                    onClick={() => void deleteChat(chat.id)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-xs text-[var(--muted)] opacity-0 transition hover:text-[var(--ink)] group-hover:opacity-100"
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-3">
        <span className="text-[11px] tracking-wide text-[var(--muted)]">
          OpenRouter · AI SDK
        </span>
        <ThemeToggle />
      </div>
    </aside>
  );
}
