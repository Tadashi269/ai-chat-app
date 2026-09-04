import { AppShell } from "@/components/app-shell";

export default function NotFound() {
  return (
    <AppShell>
      <div className="animate-fade-up flex h-full flex-col items-center justify-center px-6 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--ink)]">
          Chat not found
        </h1>
        <p className="mt-2 text-[var(--muted)]">
          This conversation does not exist or belongs to another session.
        </p>
      </div>
    </AppShell>
  );
}
