"use client";

import { Icon } from "@/components/icon";

/** The message box, shared by the home screen and a thread. */
export function Composer({
  ref,
  value,
  onChange,
  onSubmit,
  onStop,
  onEscape,
  busy,
  note,
}: {
  ref?: React.Ref<HTMLTextAreaElement>;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  /** Given while a reply can be stopped. */
  onStop?: () => void;
  onEscape?: () => void;
  busy: boolean;
  note?: string;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="composer flex items-end gap-2 p-2">
        <label htmlFor="orbit-message" className="sr-only">
          Message
        </label>
        <textarea
          ref={ref}
          id="orbit-message"
          name="message"
          rows={1}
          maxLength={16000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onEscape?.();
            // isComposing: Enter confirms a character in Japanese, Chinese or Korean input.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit();
            }
          }}
          placeholder="Write a message"
          autoComplete="off"
          className="max-h-[40dvh] min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-[16px] leading-6 [field-sizing:content]"
        />
        {onStop ? (
          <button type="button" onClick={onStop} className="btn btn-plain">
            Stop
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send"
            disabled={busy || !value.trim()}
            className="btn btn-primary w-11 px-0"
          >
            <Icon name="send" size={20} />
          </button>
        )}
      </div>
      {note && <p className="tabular pt-2 text-center text-[13px] leading-5 text-[var(--muted)]">{note}</p>}
    </form>
  );
}
