"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { ThemeToggle } from "@/components/theme-toggle";
import { authClient } from "@/lib/auth-client";
import type { Plan } from "@/lib/models";

export type ChatListItem = {
  id: string;
  title: string;
  updatedAt: string;
};

type ChatSidebarProps = {
  email: string;
  plan: Plan;
  /** Closes the phone menu; the page may not change. */
  onClose: () => void;
};

/** Splits threads, already newest first, by when they were last used. */
function byAge(chats: ChatListItem[]) {
  const today = new Date().setHours(0, 0, 0, 0);
  const age = (chat: ChatListItem) => {
    const used = Date.parse(chat.updatedAt);
    return used >= today ? "Today" : used >= today - 6 * 86_400_000 ? "This week" : "Older";
  };
  return Object.entries(Object.groupBy(chats, age)) as [string, ChatListItem[]][];
}

export function ChatSidebar({ email, plan, onClose }: ChatSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [chats, setChats] = useState<ChatListItem[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query });
    if (cursor) params.set("cursor", cursor);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/chats?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error();
        const data: { chats: ChatListItem[]; nextCursor: string | null } = await res.json();
        if (controller.signal.aborted) return;
        setChats((current) => {
          if (!cursor || !current) return data.chats;
          const seen = new Set(current.map((chat) => chat.id));
          return [...current, ...data.chats.filter((chat) => !seen.has(chat.id))];
        });
        setNextCursor(data.nextCursor);
      } catch {
        if (!controller.signal.aborted) setError("Could not load your threads. Check your connection and reload.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query && !cursor ? 200 : 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, cursor, version]);

  function search(value: string) {
    setLoading(true);
    setError(null);
    setCursor(null);
    setQuery(value);
    setVersion((v) => v + 1);
  }

  useEffect(() => {
    function onChange(event: Event) {
      const updated = (event as CustomEvent<ChatListItem>).detail;
      if (loading || query) {
        search(query);
        return;
      }
      setChats((current) => [updated, ...(current ?? []).filter((chat) => chat.id !== updated.id)]);
    }
    window.addEventListener("orbit:chat-updated", onChange);
    return () => window.removeEventListener("orbit:chat-updated", onChange);
  }, [loading, query]);

  function newThread() {
    onClose();
    router.push("/");
    document.getElementById("orbit-message")?.focus();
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
    if (loading || (chats?.length === 1 && nextCursor)) search(query);
    else setChats((current) => current?.filter((chat) => chat.id !== id) ?? null);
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
    if (!res?.ok) {
      setError("Could not rename that thread. Try again.");
      return;
    }
    const { chat } = await res.json();
    if (loading || query) search(query);
    else setChats((current) => current?.map((row) => row.id === id ? chat : row) ?? null);
  }

  async function signOut() {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="flex h-full w-full md:w-[17rem] shrink-0 flex-col bg-[var(--sidebar)]">
      <div className="flex flex-col gap-3 px-3 pb-3 pt-4">
        <Link href="/" className="wordmark hidden px-2 md:block">
          Orbit
        </Link>
        <button type="button" onClick={newThread} className="btn btn-primary">
          <Icon name="plus" />
          New thread
        </button>
      </div>

      {(query || (chats && chats.length > 0)) && (
        <div className="relative px-3 pb-2">
          <span className="pointer-events-none absolute left-6 top-0 flex h-10 items-center text-[var(--muted)] pointer-coarse:h-11">
            <Icon name="search" size={16} />
          </span>
          <label htmlFor="thread-search" className="sr-only">
            Search threads by title
          </label>
          <input
            id="thread-search"
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search titles"
            className="field min-h-10 w-full pl-9 text-[14px] pointer-coarse:min-h-11 pointer-coarse:text-[16px]"
          />
        </div>
      )}

      <nav aria-label="Threads" className="flex-1 overflow-y-auto px-2 pb-2">
        {error && (
          <p
            role="alert"
            className="alert mb-2.5"
          >
            {error}
          </p>
        )}
        {chats === null ? (
          !error && (
            <div role="status" className="flex flex-col gap-2.5 px-2.5 pt-2.5">
              <span className="sr-only">Loading threads</span>
              {["w-4/5", "w-3/5", "w-2/3"].map((width) => (
                <span key={width} className={`h-5 ${width} rounded-md bg-[var(--surface)]`} />
              ))}
            </div>
          )
        ) : chats.length === 0 ? (
          <div className="px-2 py-6">
            <p className="text-[14px] leading-6 text-[var(--muted)]">
              {query ? `No titles match “${query}”.` : "No threads yet."}
            </p>
            <button
              type="button"
              onClick={() => (query ? search("") : newThread())}
              className="btn btn-plain mt-3"
            >
              {query ? "Clear search" : "Open the first one"}
            </button>
          </div>
        ) : (
          <>
            {byAge(chats).map(([age, group]) => (
            <section key={age} aria-labelledby={`threads-${age}`} className="pb-3">
            <h2 id={`threads-${age}`} className="px-3 pb-1 pt-2 text-[13px] text-[var(--muted)]">{age}</h2>
            <ul className="flex flex-col gap-0.5">
              {group.map((chat) => {
                const active = pathname === `/chat/${chat.id}`;
                if (renaming === chat.id) {
                  return (
                    <li key={chat.id}>
                      <form
                        className="flex flex-col gap-1.5 rounded-[var(--radius)] bg-[var(--surface)] p-2"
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
                          className="field min-h-10 w-full text-[14px] pointer-coarse:min-h-11 pointer-coarse:text-[16px]"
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
                  <li
                    key={chat.id}
                    className={`flex items-center rounded-[var(--radius)] ${active ? "bg-[var(--surface)]" : ""}`}
                  >
                    <Link
                      href={`/chat/${chat.id}`}
                      aria-current={active ? "page" : undefined}
                      title={chat.title}
                      className={`min-w-0 flex-1 truncate rounded-[var(--radius)] px-3 py-2.5 text-[14px] leading-5 pointer-coarse:py-3 ${
                        active
                          ? "font-medium"
                          : "text-[var(--ink)] hover:bg-[var(--surface)] active:bg-[var(--border)]"
                      }`}
                    >
                      {chat.title}
                    </Link>
                    {active && (
                      <div className="flex shrink-0 pr-1">
                        <button
                          type="button"
                          onClick={() => setRenaming(chat.id)}
                          aria-label="Rename"
                        title="Rename"
                        className="btn-quiet"
                        >
                          <Icon name="edit" size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteChat(chat.id)}
                          onBlur={() => setPendingDelete(null)}
                          aria-label={pendingDelete === chat.id ? "Delete for good?" : "Delete"}
                          title="Delete"
                          className="btn-quiet"
                        >
                          {pendingDelete === chat.id ? "Delete for good?" : <Icon name="trash" size={16} />}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            </section>
            ))}
            {nextCursor && (
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setError(null);
                  setLoading(true);
                  setCursor(nextCursor);
                  setVersion((v) => v + 1);
                }}
                className="btn-quiet mt-1.5"
              >
                Show older threads
              </button>
            )}
          </>
        )}
      </nav>

      <div className="border-t border-[var(--border)] px-3 py-3">
        <p title={email} className="truncate px-2 text-[14px]">
          {email}
        </p>
        <div className="flex items-center gap-1">
        <p className="flex-1 px-2 text-[13px] text-[var(--muted)]">
          {plan === "pro" ? "Pro" : "Free"} plan
        </p>
        <Link
          href="/settings"
          aria-label="Settings"
          title="Settings"
          aria-current={pathname === "/settings" ? "page" : undefined}
          className="btn-quiet aria-[current]:bg-[var(--surface)] aria-[current]:text-[var(--ink)]"
        >
          <Icon name="settings" />
        </Link>
        <ThemeToggle />
        <button
          type="button"
          onClick={() => void signOut()}
          aria-label="Sign out"
          title="Sign out"
          className="btn-quiet"
        >
          <Icon name="signOut" />
        </button>
        </div>
      </div>
    </aside>
  );
}
