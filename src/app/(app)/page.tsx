export default function HomePage() {
  return (
    <div className="flex h-full flex-col justify-center px-8">
      <div className="max-w-[52ch]">
        <h1 className="text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-[var(--ink)]">
          Orbit
        </h1>
        <p className="mt-2.5 text-[15px] leading-7 text-[var(--muted)]">
          Open a thread in the list, or start a new one. Pick a model before
          you send. Free is twenty messages a day; Pro adds the
          stronger models and 500 a day.
        </p>
      </div>
    </div>
  );
}
