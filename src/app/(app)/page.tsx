import { FREE_DAILY_LIMIT } from "@/lib/models";

export default function HomePage() {
  return (
    <div className="flex h-full flex-col justify-center px-8">
      <div className="max-w-[52ch]">
        <h1 className="text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-[var(--ink)]">
          Orbit
        </h1>
        <p className="mt-2.5 text-[15px] leading-7 text-[var(--muted)]">
          Open a thread in the list, or start a new one. You
          get {FREE_DAILY_LIMIT} messages a day. Replies come from free AI models that may keep
          what you write, so leave out anything private.
        </p>
      </div>
    </div>
  );
}
