"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Composer } from "@/components/composer";
import { Icon } from "@/components/icon";
import { CopyButton, Markdown } from "@/components/markdown";
import { firstMessageKey } from "@/components/new-thread";
import { dailyLimit, modelsForPlan, type Plan } from "@/lib/models";

type ChatViewProps = {
  chatId: string;
  initialMessages: UIMessage[];
  initialCursor: string | null;
  initialUsed: number;
  plan: Plan;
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
  fetch: async (url, options) => {
    const response = await fetch(url, options);
    const chat = response.headers.get("X-Chat-Update");
    if (response.ok && chat) {
      window.dispatchEvent(new CustomEvent("orbit:chat-updated", {
        detail: JSON.parse(decodeURIComponent(chat)),
      }));
    }
    return response;
  },
  prepareSendMessagesRequest: ({ id, messages, body }) => ({
    body: { ...body, id, message: messages[messages.length - 1] },
  }),
});

function messageText(message: UIMessage) {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
}

const MessageRow = memo(function MessageRow({
  message, busy, showCaret, startEdit, onRegenerate,
}: {
  message: UIMessage;
  busy: boolean;
  showCaret: boolean;
  startEdit: (message: UIMessage) => void;
  onRegenerate?: () => void;
}) {
  const text = messageText(message);
  return (
    <article
      className={`flex min-w-0 flex-col gap-1.5 ${message.role === "user" ? "items-end" : ""}`}
    >
      <h2 className="sr-only">
        {message.role === "user" ? "You" : "Model"}
      </h2>
      {message.role === "user" ? (
        <p className="bubble text-[16px] leading-7">
          {text}
        </p>
      ) : (
        <Markdown text={text} />
      )}
      {showCaret && <span className="stream-caret" aria-hidden="true" />}
      {!busy && (
        <div className={`flex ${message.role === "user" ? "" : "-ml-2"}`}>
          <CopyButton getText={() => text} label="Copy message" />
          {message.role === "user" ? (
            <button type="button" onClick={() => startEdit(message)} className="btn-quiet">
              <Icon name="edit" size={16} />
              Edit
            </button>
          ) : (
            onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="btn-quiet"
              >
                <Icon name="retry" size={16} />
                Regenerate
              </button>
            )
          )}
        </div>
      )}
    </article>
  );
});

export function ChatView({
  chatId, initialMessages, initialCursor, initialUsed, model, plan,
}: ChatViewProps) {
  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] = useState(model);
  const [currentPlan, setCurrentPlan] = useState(plan);
  const catalog = useMemo(() => modelsForPlan(currentPlan), [currentPlan]);
  const [used, setUsed] = useState(initialUsed);
  const [cursor, setCursor] = useState(initialCursor);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const prependOffset = useRef<number | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  // Off while the reader has scrolled up, so new words do not pull them down.
  const pinned = useRef(true);

  const { messages, setMessages, sendMessage, regenerate, status, stop, error } = useChat({
    id: chatId,
    messages: initialMessages,
    throttle: 32,
    transport,
  });

  const busy = status === "submitted" || status === "streaming";

  // A failed or stopped reply can be refunded. Refresh usage after the stream settles.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (busy) {
      wasBusy.current = true;
      return;
    }
    if (!wasBusy.current) return;
    wasBusy.current = false;
    const controller = new AbortController();
    void (async () => {
      const res = await fetch("/api/models", { signal: controller.signal }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json().catch(() => null);
      if (data && !controller.signal.aborted) {
        setCurrentPlan(data.plan);
        setUsed(data.usage.used);
      }
    })();
    return () => controller.abort();
  }, [busy]);

  async function loadOlder() {
    if (!cursor || loadingHistory) return;
    setLoadingHistory(true);
    setHistoryError(false);
    try {
      const res = await fetch(`/api/chats/${chatId}?cursor=${encodeURIComponent(cursor)}`);
      if (!res.ok) throw new Error();
      const data: { messages: UIMessage[]; nextCursor: string | null } = await res.json();
      const node = scroller.current;
      if (node) prependOffset.current = node.scrollHeight - node.scrollTop;
      setMessages((current) => [...data.messages, ...current]);
      setCursor(data.nextCursor);
    } catch {
      setHistoryError(true);
    } finally {
      setLoadingHistory(false);
    }
  }

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) return;
    if (prependOffset.current !== null) {
      node.scrollTop = node.scrollHeight - prependOffset.current;
      prependOffset.current = null;
    } else if (pinned.current) {
      node.scrollTop = node.scrollHeight;
    }
  }, [messages, status, cursor]);

  const last = messages[messages.length - 1];
  const answered = last?.role === "assistant" && messageText(last).trim() !== "";
  const waitingForFirstToken = status === "submitted" || (status === "streaming" && !answered);
  const showCaret = status === "streaming" && answered;
  const failure = error
    ? readError(error)
    : last && !answered
      ? { error: "No reply arrived. This happens when a free model is busy." }
      : null;
  const options = { body: { model: selectedModel } };

  // A thread opened from the home screen arrives with its first message waiting.
  useEffect(() => {
    const key = firstMessageKey(chatId);
    const text = sessionStorage.getItem(key);
    if (!text) return;
    sessionStorage.removeItem(key);
    void sendMessage({ text }, { body: { model } });
  }, [chatId, model, sendMessage]);

  function submit() {
    if (!input.trim() || busy) return;
    pinned.current = true;
    void sendMessage({ text: input, messageId: editing ?? undefined }, options);
    setInput("");
    setEditing(null);
  }

  const startEdit = useCallback((message: UIMessage) => {
    setEditing(message.id);
    setInput(messageText(message));
    composer.current?.focus();
  }, []);

  const retry = useCallback(() => {
    void regenerate({ body: { model: selectedModel } });
  }, [regenerate, selectedModel]);

  function cancelEdit() {
    setEditing(null);
    setInput("");
  }

  async function onModelChange(next: string) {
    setSelectedModel(next);
    const res = await fetch(`/api/chats/${chatId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: next }),
    });
    if (res.ok) {
      const { chat } = await res.json();
      window.dispatchEvent(new CustomEvent("orbit:chat-updated", { detail: chat }));
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {catalog.length > 1 && (
        <header className="px-4 py-2.5 md:px-6">
          <select
            aria-label="Model"
            value={selectedModel}
            onChange={(e) => void onModelChange(e.target.value)}
            disabled={busy}
            className="field max-w-full text-[14px]"
          >
            {catalog.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
                {item.hint ? ` (${item.hint.toLowerCase()})` : ""}
              </option>
            ))}
          </select>
        </header>
      )}

      <div
        ref={scroller}
        onScroll={({ currentTarget: el }) => {
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 overflow-y-auto px-4 py-8 md:px-8"
      >
        {messages.length === 0 && !busy && !failure && (
          <h1 className="title mx-auto max-w-[44rem] pt-16">What do you want to ask?</h1>
        )}

        <div className="mx-auto flex max-w-[44rem] flex-col gap-8">
          {cursor && (
            <button type="button" className="btn-quiet self-center" disabled={loadingHistory} onClick={loadOlder}>
              {historyError ? "Retry loading older messages" : loadingHistory ? "Loading…" : "Older messages"}
            </button>
          )}
          {messages.map((message) => (
            <MessageRow
              key={message.id}
              message={message}
              busy={busy}
              showCaret={message === last && showCaret}
              startEdit={startEdit}
              onRegenerate={message === last ? retry : undefined}
            />
          ))}

          {waitingForFirstToken && (
            <p role="status" className="text-[15px] text-[var(--muted)]">
              Waiting for the first word
              <span className="stream-caret" aria-hidden="true" />
            </p>
          )}

          {failure && !busy && (
            <div
              role="alert"
              className="alert"
            >
              <p>{failure.error}</p>
              {failure.code !== "quota" && !answered && (
                <button
                  type="button"
                  onClick={retry}
                  className="min-h-8 font-medium underline"
                >
                  Try again
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto w-full max-w-[46rem] px-4 pb-3 md:px-4">
        {editing && (
          <div className="flex items-center justify-between gap-2.5 px-3 pb-1.5">
            <p role="status" className="text-[13px] leading-5 text-[var(--muted)]">
              Editing an earlier message. Sending replaces everything after it.
            </p>
            <button type="button" onClick={cancelEdit} className="btn-quiet">
              Cancel
            </button>
          </div>
        )}
        <Composer
          ref={composer}
          value={input}
          onChange={setInput}
          onSubmit={submit}
          onStop={busy ? () => void stop() : undefined}
          onEscape={() => editing && cancelEdit()}
          busy={busy}
          note={`${used} of ${dailyLimit(currentPlan)} today`}
        />
      </div>
    </div>
  );
}
