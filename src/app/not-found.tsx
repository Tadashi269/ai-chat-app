export default function NotFound() {
  return (
    <div className="flex h-full flex-col justify-center px-8">
      <div className="max-w-[52ch]">
        <h1 className="text-[28px] font-medium leading-[1.15] text-[var(--ink)]">
          Thread not found
        </h1>
        <p className="mt-2.5 text-[15px] leading-7 text-[var(--muted)]">
          It is missing, or it belongs to another account. Open a thread from
          the list.
        </p>
      </div>
    </div>
  );
}
