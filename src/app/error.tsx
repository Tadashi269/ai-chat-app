"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="flex h-full flex-col justify-center px-4 py-16 md:px-8">
      <div className="max-w-[52ch]">
        <h1 className="text-[28px] font-medium leading-[1.15] text-[var(--ink)]">
          This page did not load
        </h1>
        <p className="mt-2.5 text-[15px] leading-7 text-[var(--muted)]">
          The error is on our side and has been recorded. Your saved threads are not affected.
        </p>
        <button
          type="button"
          onClick={reset}
          className="btn mt-3.5 min-h-11 bg-[var(--accent)] px-4 text-[14px] text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
