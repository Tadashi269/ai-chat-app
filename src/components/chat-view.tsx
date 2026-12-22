"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CopyButton, Markdown } from "@/components/markdown";
import type { CatalogModel } from "@/lib/models";

type ChatViewProps = {
  chatId: string;
  initialMessages: UIMessage[];
  model: string;
};

// Non-2xx responses surface as the raw JSON body; show just its message.
function readError(error: Error): { error: string; code?: string } {
  try {
    const parsed = JSON.parse(error.message);
    if (typeof parsed?.error === "string") return parsed;
  } catch {}
  return { error: error.message };
}

// The server rebuilds history from the database; send only the new turn.
const transport = new DefaultChatTransport({
  api: "/api/chat",
  prepareSendMessagesRequest: ({ id, messages, body }) => ({
    body: { ...body, id, message: messages[messages.length - 1] },
  }),
});

function messageText(message: UIMessage) {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
}

export function ChatView({ chatId, initialMessages, model }: ChatViewProps) {
  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] = useState(model);
  const [catalog, setCatalog] = useState<CatalogModel[]>([]);
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);

  const { messages, sendMessage, regenerate, status, stop, error } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
  });

  const busy = status === "submitted" || status === "streaming";

  // Runs on load and after every reply, so the count and titles stay current.
  useEffect(() => {
    if (busy) return;
    window.dispatchEvent(new Event("orbit:chats-changed"));
    void (async () => {
      const res = await fetch("/api/models").catch(() => null);
      if (!res?.ok) return;
      const data = await res.json();
      setCatalog(data.models);
      setUsage(data.usage);
    })();
  }, [busy]);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, status]);

  const last = messages[messages.length - 1];
  const waitingForFirstToken =
    status === "submitted" ||
    (status === "streaming" && last?.role !== "assistant");
  const showCaret = status === "streaming" && last?.role === "assistant";
  const failure = error ? readError(error) : null;
  const options = { body: { model: selectedModel } };

  function submit() {
    if (!input.trim() || busy) return;
    void sendMessage({ text: input, messageId: editing ?? undefined }, options);
    setInput("");
    setEditing(null);
  }

  function startEdit(message: UIMessage) {
    setEditing(message.id);
    setInput(messageText(message));
    composer.current?.focus();
  }

  function cancelEdit() {
    setEditing(null);
    setInput("");
  }

  async function onModelChange(next: string) {
    setSelectedModel(next);
    await fetch(`/api/chats/${chatId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: next }),
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-4 px-4 py-2.5 md:px-6">
        <label className="flex min-w-0 items-center gap-2">
          <span className="sr-only">Model</span>
          <select
            value={selectedModel}
            onChange={(e) => void onModelChange(e.target.value)}
            disabled={busy}
            className="min-h-9 max-w-full pointer-coarse:min-h-11 border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 font-mono text-[12px] text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {(catalog.length > 0
              ? catalog
              : [{ id: selectedModel, label: selectedModel, hint: "", plan: "free" as const }]
            ).map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
                {item.hint ? ` (${item.hint.toLowerCase()})` : ""}
              </option>
            ))}
          </select>
        </label>
        {usage && (
          <p className="tabular shrink-0 text-[13px] text-[var(--muted)]">
            {usage.used} of {usage.limit} today
          </p>
        )}
      </header>

      <div ref={scroller} className="flex-1 overflow-y-auto px-4 py-7 md:px-6">
        {messages.length === 0 && (
          <div className="mx-auto max-w-[65ch] pt-16">
            <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-[var(--ink)]">
              New thread
            </h1>
            <p className="mt-2.5 max-w-[52ch] text-[15px] leading-7 text-[var(--muted)]">
              Pick a model, then type below. Replies are saved to this thread.
            </p>
          </div>
        )}

        <div className="mx-auto flex max-w-[65ch] flex-col gap-7">
          {messages.map((message, index) => {
            const isLast = index === messages.length - 1;
            return (
              <article key={message.id} className="flex min-w-0 flex-col gap-1.5">
                <h2 className="text-[13px] font-normal text-[var(--muted)]">
                  {message.role === "user" ? "You" : "Model"}
                </h2>
                {message.role === "user" ? (
                  <p className="whitespace-pre-wrap text-[16px] leading-7 text-[var(--ink)] [overflow-wrap:anywhere]">
                    {messageText(message)}
                  </p>
                ) : (
                  <Markdown text={messageText(message)} />
                )}
                {isLast && showCaret && <span className="stream-caret" aria-hidden="true" />}
                {!busy && (
                  <div className="-ml-2 flex">
                    <CopyButton getText={() => messageText(message)} label="Copy message" />
                    {message.role === "user" ? (
                      <button type="button" onClick={() => startEdit(message)} className="btn-quiet">
                        Edit
                      </button>
                    ) : (
                      isLast && (
                        <button
                          type="button"
                          onClick={() => void regenerate(options)}
                          className="btn-quiet"
                        >
                          Regenerate
                        </button>
                      )
                    )}
                  </div>
                )}
              </article>
            );
          })}

          {waitingForFirstToken && (
            <p role="status" className="text-[13px] text-[var(--muted)]">
              Waiting for the first word
              <span className="stream-caret" aria-hidden="true" />
            </p>
          )}

          {failure && !busy && (
            <div
              role="alert"
              className="bg-[var(--danger-bg)] px-3 py-2.5 text-[14px] leading-6 text-[var(--danger-ink)]"
            >
              <p>{failure.error}</p>
              {failure.code === "quota" ? (
                <Link href="/settings" className="underline">
                  See plans
                </Link>
              ) : (
                last?.role === "user" && (
                  <button
                    type="button"
                    onClick={() => void regenerate(options)}
                    className="underline"
                  >
                    Try again
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>

      <form
        className="bg-[var(--panel)] px-4 py-3.5 md:px-6 md:py-[18px]"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {editing && (
          <div className="mx-auto flex max-w-[65ch] items-center justify-between gap-2.5 pb-1.5">
            <p role="status" className="text-[13px] leading-5 text-[var(--muted)]">
              Editing an earlier message. Sending replaces everything after it.
            </p>
            <button type="button" onClick={cancelEdit} className="btn-quiet">
              Cancel
            </button>
          </div>
        )}
        <div className="mx-auto flex max-w-[65ch] items-end gap-2.5">
          <label htmlFor="orbit-message" className="sr-only">
            Message
          </label>
          <textarea
            ref={composer}
            id="orbit-message"
            name="message"
            rows={2}
            maxLength={16000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && editing) cancelEdit();
              // isComposing: Enter confirms a character in Japanese, Chinese or Korean input.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Write a message"
            autoComplete="off"
            className="field max-h-[40dvh] min-h-11 min-w-0 flex-1 resize-none px-3.5 py-2.5 text-[16px] leading-6 [field-sizing:content]"
          />
          {busy ? (
            <button
              type="button"
              onClick={() => void stop()}
              className="btn min-h-11 border border-[var(--border)] px-4 text-[14px] text-[var(--ink)] hover:bg-[var(--surface)] active:bg-[var(--border)]"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="btn min-h-11 bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
            >
              Send
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
