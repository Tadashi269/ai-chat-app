"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";
import { Composer } from "@/components/composer";
import { Icon } from "@/components/icon";
import { CopyButton, Markdown } from "@/components/markdown";
import { firstMessageKey } from "@/components/new-thread";
import type { CatalogModel } from "@/lib/models";

type ChatViewProps = {
  chatId: string;
  initialMessages: UIMessage[];
  model: string;
  canSearch: boolean;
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

function Sources({ message }: { message: UIMessage }) {
  const sources = message.parts.filter((part) => part.type === "source-url");
  if (sources.length === 0) return null;
  return (
    <div className="text-[14px] leading-6">
      <h3 className="font-medium">Sources</h3>
      <ol className="list-decimal pl-6 text-[var(--muted)]">
        {sources.map(({ sourceId, url, title }) => (
          <li key={sourceId}>
            <a href={url} target="_blank" rel="noopener noreferrer" className="link break-words">
              {title}
            </a>{" "}
            {new URL(url).hostname}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ChatView({ chatId, initialMessages, model, canSearch }: ChatViewProps) {
  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] = useState(model);
  const [catalog, setCatalog] = useState<CatalogModel[]>([]);
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const [search, setSearch] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  // Off while the reader has scrolled up, so new words do not pull them down.
  const pinned = useRef(true);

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
    if (!node || !pinned.current) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, status]);

  const last = messages[messages.length - 1];
  const answered = last?.role === "assistant" && messageText(last).trim() !== "";
  const waitingForFirstToken = status === "submitted" || (status === "streaming" && !answered);
  const showCaret = status === "streaming" && answered;
  const failure = error
    ? readError(error)
    : last && !answered
      ? { error: "No reply arrived. This happens when a free model is busy." }
      : null;
  const options = { body: { model: selectedModel, search } };

  // A thread opened from the home screen arrives with its first message waiting.
  useEffect(() => {
    const key = firstMessageKey(chatId);
    const first = sessionStorage.getItem(key);
    if (!first) return;
    sessionStorage.removeItem(key);
    const { text, search } = JSON.parse(first);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of what the home screen left in browser storage
    setSearch(search);
    void sendMessage({ text }, { body: { model, search } });
  }, [chatId, model, sendMessage]);

  function submit() {
    if (!input.trim() || busy) return;
    pinned.current = true;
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
          {messages.map((message, index) => {
            const isLast = index === messages.length - 1;
            return (
              <article
                key={message.id}
                className={`flex min-w-0 flex-col gap-1.5 ${message.role === "user" ? "items-end" : ""}`}
              >
                <h2 className="sr-only">
                  {message.role === "user" ? "You" : "Model"}
                </h2>
                {message.role === "user" ? (
                  <p className="bubble text-[16px] leading-7">
                    {messageText(message)}
                  </p>
                ) : (
                  <>
                    <Markdown text={messageText(message)} />
                    {!(isLast && busy) && messageText(message).trim() && <Sources message={message} />}
                  </>
                )}
                {isLast && showCaret && <span className="stream-caret" aria-hidden="true" />}
                {!busy && (
                  <div className={`flex ${message.role === "user" ? "" : "-ml-2"}`}>
                    <CopyButton getText={() => messageText(message)} label="Copy message" />
                    {message.role === "user" ? (
                      <button type="button" onClick={() => startEdit(message)} className="btn-quiet">
                        <Icon name="edit" size={16} />
                        Edit
                      </button>
                    ) : (
                      isLast && (
                        <button
                          type="button"
                          onClick={() => void regenerate(options)}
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
          })}

          {waitingForFirstToken && (
            <p role="status" className="text-[15px] text-[var(--muted)]">
              {search ? "Searching the web" : "Waiting for the first word"}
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
                  onClick={() => void regenerate(options)}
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
          search={search}
          onSearchChange={canSearch ? setSearch : undefined}
          note={usage ? `${usage.used} of ${usage.limit} today` : "\u00a0"}
        />
      </div>
    </div>
  );
}
