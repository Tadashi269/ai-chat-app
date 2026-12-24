"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Composer } from "@/components/composer";
import { FREE_DAILY_LIMIT } from "@/lib/models";

const STARTERS = [
  "Explain how vaccines work in plain words",
  "Help me write a polite reminder email",
  "Plan three quick dinners for this week",
];

/** Hands the first message to the thread page, which sends it. */
export const firstMessageKey = (chatId: string) => `orbit:first:${chatId}`;

export function NewThread({ canSearch }: { canSearch: boolean }) {
  const router = useRouter();
  const composer = useRef<HTMLTextAreaElement>(null);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    if (!input.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw new Error();
      const { chat } = await res.json();
      sessionStorage.setItem(firstMessageKey(chat.id), JSON.stringify({ text: input, search }));
      router.push(`/chat/${chat.id}`);
    } catch {
      setError("Could not start the thread. Check your connection and send it again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col justify-center px-4 py-10 md:px-8">
      <div className="mx-auto w-full max-w-[44rem]">
        <h1 className="title text-[clamp(30px,5vw,40px)]">What do you want to ask?</h1>
        <div className="mt-6">
          <Composer
            ref={composer}
            value={input}
            onChange={setInput}
            onSubmit={() => void start()}
            busy={busy}
            search={search}
            onSearchChange={canSearch ? setSearch : undefined}
          />
        </div>
        {error && (
          <p role="alert" className="alert mt-3">
            {error}
          </p>
        )}
        <ul aria-label="Ideas to start from" className="mt-4">
          {STARTERS.map((text) => (
            <li key={text} className="border-b border-[var(--border)] last:border-0">
              <button
                type="button"
                onClick={() => {
                  setInput(text);
                  composer.current?.focus();
                }}
                className="min-h-12 w-full rounded-[var(--radius)] px-3 text-left text-[15px] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)] active:bg-[var(--border)]"
              >
                {text}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-6 px-3 text-[14px] leading-6 text-[var(--muted)]">
          You get {FREE_DAILY_LIMIT} messages a day. Replies come from free AI models that may keep
          what you write, so leave out anything private.
        </p>
      </div>
    </div>
  );
}
