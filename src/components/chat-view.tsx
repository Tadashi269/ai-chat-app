"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogModel } from "@/lib/models";

type ChatViewProps = {
  chatId: string;
  initialMessages: UIMessage[];
  model: string;
};

// Non-2xx responses surface as the raw JSON body; show just its message.
function errorText(error: Error) {
  try {
    const parsed = JSON.parse(error.message);
    if (typeof parsed?.error === "string") return parsed.error;
  } catch {}
  return error.message;
}

function messageText(message: UIMessage) {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
}

export function ChatView({ chatId, initialMessages, model }: ChatViewProps) {
  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] = useState(model);
  const [catalog, setCatalog] = useState<CatalogModel[]>([]);
  const [planHint, setPlanHint] = useState<string | null>(null);
  const selectedModelRef = useRef(model);
  const prevStatus = useRef<string>("ready");
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    selectedModelRef.current = selectedModel;
  }, [selectedModel]);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/models", { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      setCatalog(data.models);
      setPlanHint(data.catalogHint);
    })();
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        credentials: "include",
        // The server rebuilds history from the database; send only the new turn.
        prepareSendMessagesRequest: ({ id, messages, body }) => ({
          body: {
            ...body,
            id,
            message: messages[messages.length - 1],
            model: selectedModelRef.current,
          },
        }),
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

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, status]);

  const busy = status === "submitted" || status === "streaming";
  const last = messages[messages.length - 1];
  const waitingForFirstToken =
    status === "submitted" ||
    (status === "streaming" && last?.role !== "assistant");
  const showCaret = status === "streaming" && last?.role === "assistant";
  const disabledReason = busy
    ? "Wait for this reply to finish, or stop it."
    : !input.trim()
      ? "Type a message to send."
      : null;

  async function onModelChange(next: string) {
    setSelectedModel(next);
    await fetch(`/api/chats/${chatId}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: next }),
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-4 px-6 py-2.5">
        <label className="flex min-w-0 items-center gap-2">
          <span className="sr-only">Model</span>
          <select
            value={selectedModel}
            onChange={(e) => void onModelChange(e.target.value)}
            disabled={busy}
            className="max-w-full border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 font-mono text-[12px] text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {(catalog.length > 0
              ? catalog
              : [{ id: selectedModel, label: selectedModel, hint: "", plan: "free" as const }]
            ).map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
                {item.hint ? ` · ${item.hint}` : ""}
              </option>
            ))}
          </select>
        </label>
        {busy && (
          <button
            type="button"
            onClick={() => stop()}
            className="btn min-h-11 border border-[var(--border)] px-3.5 text-[13px] text-[var(--ink)] hover:bg-[var(--surface)] active:bg-[var(--border)]"
          >
            Stop
          </button>
        )}
      </header>

      <div ref={scroller} className="flex-1 overflow-y-auto px-6 py-7">
        {messages.length === 0 && (
          <div className="mx-auto max-w-[65ch] pt-16">
            <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-[var(--ink)]">
              Empty thread
            </h1>
            <p className="mt-2.5 max-w-[52ch] text-[15px] leading-7 text-[var(--muted)]">
              Pick a model, then type below. The reply is stored when the
              stream ends.
            </p>
            {planHint && (
              <p className="mt-2.5 font-mono text-[12px] text-[var(--muted)]">
                {planHint}
              </p>
            )}
          </div>
        )}

        <div className="mx-auto flex max-w-[65ch] flex-col gap-7">
          {messages.map((message, index) => {
            const isLast = index === messages.length - 1;
            return (
              <article key={message.id} className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] text-[var(--muted)]">
                  {message.role === "user" ? "you" : "model"}
                </span>
                <p className="whitespace-pre-wrap text-[16px] leading-7 text-[var(--ink)]">
                  {messageText(message)}
                  {isLast && showCaret ? (
                    <span className="stream-caret" aria-hidden="true" />
                  ) : null}
                </p>
              </article>
            );
          })}

          {waitingForFirstToken && (
            <p className="font-mono text-[12px] text-[var(--muted)]">
              waiting for first token
              <span className="stream-caret" aria-hidden="true" />
            </p>
          )}

          {error && (
            <p
              role="alert"
              aria-live="assertive"
              className="bg-[var(--danger-bg)] px-3 py-2.5 text-[14px] leading-6 text-[var(--danger-ink)]"
            >
              {errorText(error)}
            </p>
          )}
        </div>
      </div>

      <form
        className="bg-[var(--panel)] px-6 py-[18px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim() || busy) return;
          void sendMessage({ text: input });
          setInput("");
        }}
      >
        <div className="mx-auto flex max-w-[65ch] items-end gap-2.5">
          <label htmlFor="orbit-message" className="sr-only">
            Message
          </label>
          <textarea
            id="orbit-message"
            name="message"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (!input.trim() || busy) return;
                void sendMessage({ text: input });
                setInput("");
              }
            }}
            disabled={busy}
            placeholder="Write a turn…"
            autoComplete="off"
            spellCheck
            className="min-h-11 min-w-0 flex-1 resize-none border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[16px] leading-6 text-[var(--ink)] placeholder:text-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            title={disabledReason ?? "Send"}
            className="btn min-h-11 bg-[var(--accent)] px-4 text-[13px] font-medium text-[var(--on-accent)] hover:bg-[var(--accent-hover)] active:bg-black dark:active:bg-white"
          >
            {busy ? "Busy" : "Send"}
          </button>
        </div>
        {disabledReason && (busy || !input.trim()) && (
          <p className="mx-auto mt-2.5 max-w-[65ch] font-mono text-[11px] text-[var(--muted)]">
            {disabledReason}
          </p>
        )}
      </form>
    </div>
  );
}
