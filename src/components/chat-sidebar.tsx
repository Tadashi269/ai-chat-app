"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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

const PAGE = 50;

export function ChatSidebar({ email, plan }: ChatSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [chats, setChats] = useState<ChatListItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  const refresh = () => setVersion((v) => v + 1);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ q: query, limit: String(limit) });
    const timer = setTimeout(
      async () => {
        const res = await fetch(`/api/chats?${params}`).catch(() => null);
        if (cancelled) return;
        if (!res?.ok) {
          setError("Could not load your threads. Check your connection and reload.");
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        setChats(data.chats);
        setHasMore(data.hasMore);
      },
      query ? 200 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pathname, query, limit, version]);

  useEffect(() => {
    window.addEventListener("orbit:chats-changed", refresh);
    return () => window.removeEventListener("orbit:chats-changed", refresh);
  }, []);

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
      refresh();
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

    setPendingDelete(null);
    setError(null);
    const res = await fetch(`/api/chats/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      setError("Could not delete that thread. Try again.");
      return;
    }
    refresh();
    if (pathname === `/chat/${id}`) router.push("/");
  }

  async function renameChat(id: string, title: string) {
    setRenaming(null);
    if (!title.trim()) return;
    setError(null);
    const res = await fetch(`/api/chats/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }).catch(() => null);
    if (!res?.ok) setError("Could not rename that thread. Try again.");
    refresh();
  }

  async function signOut() {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="flex h-full w-full md:w-[15.5rem] shrink-0 flex-col bg-[var(--sidebar)]">
      <div className="flex items-center justify-between gap-2.5 px-3.5 py-3.5">
        <Link
          href="/"
          className="hidden font-mono text-[15px] font-medium tracking-tight text-[var(--ink)] md:block"
        >
          Orbit
        </Link>
        <button
          type="button"
          onClick={() => void createChat()}
          disabled={creating}
          aria-busy={creating}
          className="btn min-h-11 bg-[var(--accent)] px-3 text-[14px] text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
        >
          {creating ? "Opening…" : "New thread"}
        </button>
      </div>

      {(query || (chats && chats.length > 0)) && (
        <div className="px-3.5 pb-2.5">
          <label htmlFor="thread-search" className="sr-only">
            Search threads by title
          </label>
          <input
            id="thread-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles"
            className="field min-h-9 w-full px-2.5 text-[14px] pointer-coarse:min-h-11 pointer-coarse:text-[16px]"
          />
        </div>
      )}

      <nav aria-label="Threads" className="flex-1 overflow-y-auto px-2 pb-2">
        {error && (
          <p
            role="alert"
            className="mb-2.5 bg-[var(--danger-bg)] px-2.5 py-2 text-[13px] leading-5 text-[var(--danger-ink)]"
          >
            {error}
          </p>
        )}
        {chats === null ? (
          !error && (
            <div role="status" className="flex flex-col gap-2.5 px-2.5 pt-2.5">
              <span className="sr-only">Loading threads</span>
              {["w-4/5", "w-3/5", "w-2/3"].map((width) => (
                <span key={width} className={`h-5 ${width} bg-[var(--surface)]`} />
              ))}
            </div>
          )
        ) : chats.length === 0 ? (
          <div className="px-2.5 py-10">
            <p className="text-[14px] leading-6 text-[var(--muted)]">
              {query ? `No titles match “${query}”.` : "No threads yet."}
            </p>
            <button
              type="button"
              onClick={() => (query ? setQuery("") : void createChat())}
              disabled={creating}
              className="btn mt-2.5 min-h-11 border border-[var(--border)] px-3 text-[14px] text-[var(--ink)] hover:bg-[var(--surface)] active:bg-[var(--border)]"
            >
              {query ? "Clear search" : "Open the first one"}
            </button>
          </div>
        ) : (
          <>
            <ul className="flex flex-col gap-0.5">
              {chats.map((chat) => {
                const active = pathname === `/chat/${chat.id}`;
                if (renaming === chat.id) {
                  return (
                    <li key={chat.id}>
                      <form
                        className="flex flex-col gap-1.5 bg-[var(--surface)] p-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void renameChat(
                            chat.id,
                            String(new FormData(e.currentTarget).get("title")),
                          );
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setRenaming(null);
                        }}
                      >
                        <label htmlFor="rename" className="sr-only">
                          Thread title
                        </label>
                        <input
                          id="rename"
                          name="title"
                          defaultValue={chat.title}
                          maxLength={60}
                          required
                          autoFocus
                          onFocus={(e) => e.currentTarget.select()}
                          className="field min-h-9 w-full px-2 text-[14px] pointer-coarse:min-h-11 pointer-coarse:text-[16px]"
                        />
                        <div className="flex">
                          <button type="submit" className="btn-quiet">
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenaming(null)}
                            className="btn-quiet"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    </li>
                  );
                }
                return (
                  <li key={chat.id} className={active ? "bg-[var(--surface)]" : undefined}>
                    <Link
                      href={`/chat/${chat.id}`}
                      aria-current={active ? "page" : undefined}
                      title={chat.title}
                      className={`block min-h-11 truncate px-2.5 py-3 text-[14px] leading-5 ${
                        active
                          ? "text-[var(--ink)]"
                          : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)] active:bg-[var(--border)]"
                      }`}
                    >
                      {chat.title}
                    </Link>
                    {active && (
                      <div className="flex px-0.5 pb-1.5">
                        <button
                          type="button"
                          onClick={() => setRenaming(chat.id)}
                          className="btn-quiet"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteChat(chat.id)}
                          onBlur={() => setPendingDelete(null)}
                          className="btn-quiet"
                        >
                          {pendingDelete === chat.id ? "Delete for good?" : "Delete"}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {hasMore && (
              <button
                type="button"
                onClick={() => setLimit((n) => n + PAGE)}
                className="btn-quiet mt-1.5"
              >
                Show older threads
              </button>
            )}
          </>
        )}
      </nav>

      <div className="flex flex-col gap-2 px-3.5 py-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] text-[var(--ink)]">
            {email}
          </p>
          <p className="text-[13px] text-[var(--muted)]">{plan === "pro" ? "Pro" : "Free"} plan</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/settings"
            className={`btn-quiet -ml-2 ${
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
              className="btn min-h-11 border border-[var(--border)] px-2.5 text-[13px] text-[var(--muted)] hover:text-[var(--ink)] active:bg-[var(--surface)]"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
