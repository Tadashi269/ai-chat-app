"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";

type ChatViewProps = {
  chatId: string;
  initialMessages: UIMessage[];
  model: string;
};

export function ChatView({ chatId, initialMessages, model }: ChatViewProps) {
  const [input, setInput] = useState("");
  const prevStatus = useRef<string>("ready");
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        credentials: "include",
      }),
    [],
  );

  const { messages, sendMessage, status, stop, error } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
  });

  useEffect(() => {
    if (prevStatus.current !== "ready" && status === "ready") {
      window.dispatchEvent(new Event("orbit:chats-changed"));
    }
    prevStatus.current = status;
  }, [status]);

  const busy = status === "submitted" || status === "streaming";

  return (
    <div className="animate-fade-in flex h-full min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-[var(--border)] px-6 py-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--muted)]">
            Model
          </p>
          <p className="font-mono text-sm text-[var(--ink)]">{model}</p>
        </div>
        {busy && (
          <button
            type="button"
            onClick={() => stop()}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--ink)] transition hover:bg-[var(--surface)]"
          >
            Stop
          </button>
        )}
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
        {messages.length === 0 && (
          <div className="animate-fade-up mx-auto max-w-xl pt-20 text-center">
            <h1 className="font-[family-name:var(--font-display)] text-4xl text-[var(--ink)]">
              Start a conversation
            </h1>
            <p className="mt-3 text-[var(--muted)]">
              Type below to begin. Replies stream in quietly.
            </p>
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={`animate-fade-up mx-auto flex max-w-2xl flex-col gap-1.5 ${
              message.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
              {message.role === "user" ? "You" : "Assistant"}
            </span>
            <div
              className={`max-w-full whitespace-pre-wrap px-4 py-3 text-[15px] leading-relaxed ${
                message.role === "user"
                  ? "rounded-2xl rounded-br-md bg-[var(--accent)] text-[var(--on-accent)]"
                  : "rounded-2xl rounded-bl-md bg-[var(--surface)] text-[var(--ink)]"
              }`}
            >
              {message.parts.map((part, index) =>
                part.type === "text" ? (
                  <span key={`${message.id}-${index}`}>{part.text}</span>
                ) : null,
              )}
            </div>
          </div>
        ))}

        {error && (
          <p className="mx-auto max-w-2xl rounded-md bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger-ink)] ring-1 ring-[var(--danger-ring)]">
            {error.message}
          </p>
        )}
      </div>

      <form
        className="border-t border-[var(--border)] bg-[var(--panel)]/80 px-6 py-4 backdrop-blur-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim() || busy) return;
          void sendMessage({ text: input });
          setInput("");
        }}
      >
        <div className="mx-auto flex max-w-2xl gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
            placeholder="Message Orbit…"
            className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-4 py-3 text-[15px] text-[var(--ink)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--ink)] disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
